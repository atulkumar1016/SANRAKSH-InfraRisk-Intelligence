"""Builds data.js for the prototype dashboard from the Flash Report dataset.
Usage: python build_data.py [SANRAKSH_Final_Dataset.csv] [SANRAKSH_Delay_Reasons.csv]
Prototype scale on purpose: models learn from the last 2 years only (full history is the real project).
Three models: delay risk, cost-rise risk, "months the date moves if it slips". Plus: similar past projects, evidence for each
suggestion rule, stated delay reasons, and a risk-adjusted agency scorecard. No accuracy numbers are written out."""
import sys, os, json, warnings
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier as HGC, HistGradientBoostingRegressor as HGR
from sklearn.neighbors import NearestNeighbors
warnings.filterwarnings("ignore")

CSV = sys.argv[1] if len(sys.argv) > 1 else "SANRAKSH_Final_Dataset.csv"
RSN = sys.argv[2] if len(sys.argv) > 2 else "SANRAKSH_Delay_Reasons.csv"
d = pd.read_csv(CSV, low_memory=False)
mi = lambda c: (lambda s: s.dt.year * 12 + s.dt.month)(pd.to_datetime(d[c], format="%Y-%m", errors="coerce"))
d["sector_code"] = d.sector.astype("category").cat.codes
d["cost_over"] = d.cost_anticipated_cr / d.cost_original_cr - 1
d["slip_m"] = mi("commissioning_anticipated") - mi("commissioning_original")
d["months_left"] = mi("commissioning_anticipated") - mi("report_month")
d["age_m"] = mi("report_month") - mi("date_of_approval")
d["gap"] = d.time_elapsed_TE - d.fin_progress_FP
EXT = ["wpi_all", "usd_inr_monthly_mean", "labour_cost_rs", "rainfall_avg_mm"]
F = ["fin_progress_FP", "time_elapsed_TE", "gap", "cost_over", "slip_m", "months_left", "age_m", "exp_velocity_cr_per_month"] + EXT + ["sector_code"]
d[F] = d[F].replace([np.inf, -np.inf], np.nan)
Y, YC, YM = "target_slip_6m_ge3", "cost_up5", "slip_6m_months"
d[YC] = (d.target_cost_growth_6m_pct >= 5).astype(float).where(d.target_cost_growth_6m_pct.notna())  # 1 = cost estimate up 5%+ in 6 months
d[YM] = d.target_slip_6m_months.clip(0, 24)
win = lambda df, a, b: df[(df.report_month >= a) & (df.report_month <= b)]
pct = lambda p: np.floor(p * 100 + .5).astype(int)  # whole percent so the shown number and the band always agree
r = lambda x, k=3: None if pd.isna(x) else round(float(x), k)
nn = lambda v: None if pd.isna(v) else v  # NaN is not valid JSON
lab = lambda y: d[d[y].notna()]
fit = lambda df, y: HGC(max_iter=150, learning_rate=.05, max_leaf_nodes=15, min_samples_leaf=40, l2_regularization=1., random_state=42).fit(df[F], df[y])
slipped = lambda df: df[(df[Y] == 1) & df[YM].notna()]
fit_reg = lambda df: HGR(loss="absolute_error", max_iter=150, learning_rate=.05, max_leaf_nodes=15, min_samples_leaf=40, random_state=42).fit(slipped(df)[F], slipped(df)[YM])  # "if it slips, by how many months"
W, A, B = ("2022-10", "2024-09"), ("2021-10", "2023-09"), ("2024-04", "2024-09")  # final training window; backtest train; backtest score (6 months label gap)

# final models on the last 2 years, score the latest report month
run = d.report_month.max()
tr, trc = win(lab(Y), *W), win(lab(YC), *W)
m1, m2, m3 = fit(tr, Y), fit(trc, YC), fit_reg(tr)
cur = d[d.report_month == run].copy()
cur["p"], cur["pc"], cur["dm"] = m1.predict_proba(cur[F])[:, 1], m2.predict_proba(cur[F])[:, 1], m3.predict(cur[F])
cur["pp"] = pct(cur.p); cur["ds"] = np.round(cur.dm).astype(int)
cur["b"] = np.where(cur.pp >= 50, "red", np.where(cur.pp >= 25, "amber", "green"))

# agency scorecard: models trained BEFORE the scoring months, one snapshot per project, observed slips vs what the model expected for the same projects
te = win(lab(Y), *B); te = te.assign(p=fit(win(lab(Y), *A), Y).predict_proba(te[F])[:, 1])
tec = win(lab(YC), *B); tec = tec.assign(p=fit(win(lab(YC), *A), YC).predict_proba(tec[F])[:, 1])
snap = te.sort_values("report_month").drop_duplicates("project_code")
ag = snap.groupby("agency").apply(lambda g: pd.Series(dict(n=len(g), o=g[Y].mean(), e=g.p.mean(), z=(g[Y].sum() - g.p.sum()) / max(np.sqrt((g.p * (1 - g.p)).sum()), 1e-9))))
ag = ag[ag.n >= 10].copy(); ag["diff"] = ag.o - ag.e
ag["rawRank"], ag["fairRank"] = ag.o.rank(method="first").astype(int), ag["diff"].rank(method="first").astype(int)  # 1 = best
ag["v"] = np.where(ag.z <= -1.5, "better", np.where(ag.z >= 1.5, "worse", "as expected"))
curc = cur.groupby("agency").agg(cn=("project_code", "size"), hi=("b", lambda s: (s == "red").mean()))
agencies = [dict(a=i, n=int(v.n), o=r(v.o), e=r(v.e), z=r(v.z, 2), v=v.v, rawRank=int(v.rawRank), fairRank=int(v.fairRank), cn=int(curc.cn.get(i, 0)), hi=r(curc.hi.get(i)))
            for i, v in ag.sort_values("diff").iterrows()]

# evidence behind each suggestion rule: of past project-months that matched, how many slipped (or saw cost rise) in the next 6 months?
H = tr
RULES = {"date": (lambda x: x.months_left < 0, Y), "moved": (lambda x: x.slip_m >= 12, Y),
         "late": (lambda x: (x.time_elapsed_TE > .9) & (x.fin_progress_FP < .7), Y),
         "visit": (lambda x: (x.months_left >= 0) & (x.months_left <= 6) & (x.fin_progress_FP < .8), Y), "cost": (lambda x: x.cost_over >= .2, YC)}
rules = {}
for k, (f, y) in RULES.items():
    z = win(lab(y), *W); m = f(z).fillna(False)
    rules[k] = dict(y="delay" if y == Y else "cost", n=int(m.sum()), rate=r(z[y][m].mean()), other=r(z[y][~m].mean()))
m = tec.p >= .10
rules["cost2"] = dict(y="cost", n=int(m.sum()), rate=r(tec[YC][m].mean()), other=r(tec[YC][~m].mean()))

# similar past projects: same sector, similar progress, schedule and cost; what happened to them in the next 6 months
S = ["gap", "fin_progress_FP", "time_elapsed_TE", "slip_m", "cost_over", "months_left"]
lim = {"slip_m": (0, 60), "cost_over": (0, 1), "months_left": (-24, 60)}
def prep(df):
    o = df[S].replace([np.inf, -np.inf], np.nan).copy()
    for k, (lo, hi) in lim.items(): o[k] = o[k].clip(lo, hi)
    return o
med, sd = prep(H).median(), prep(H).std().replace(0, 1)
Z = lambda df: ((prep(df).fillna(med) - med) / sd).values
sim = {}
for sec, g in cur.groupby("sector"):
    hh = H[H.sector == sec]; hh = hh if len(hh) >= 500 else H
    idx = NearestNeighbors(n_neighbors=min(300, len(hh))).fit(Z(hh)).kneighbors(Z(g))[1]; codes = hh.project_code.values
    for c, row in zip(g.project_code, idx):
        seen, pick = set(), []
        for i in row:
            if codes[i] not in seen: seen.add(codes[i]); pick.append(i)
            if len(pick) == 40: break
        s = hh.iloc[pick]; sl = s[s[Y] == 1][YM]
        sim[c] = dict(n=len(s), s=r(s[Y].mean()), smo=r(sl.median(), 0) if len(sl) >= 5 else None)

# stated delay reasons from the reports (printed only for some projects, only after they are late, so not used as a model input)
rsec, rown = {}, {}
if os.path.exists(RSN):
    rs = pd.read_csv(RSN, low_memory=False); rs["tags"] = rs.delay_reason_tags.fillna("").str.split(";")
    rs = rs.explode("tags"); rs = rs[~rs.tags.isin(["", "other", "covid"])].drop_duplicates(["project_code", "tags"])
    for sec, g in rs.groupby("sector"):
        n = g.project_code.nunique()
        if n >= 10: rsec[sec] = dict(n=int(n), t=[[t, r(c / n, 2)] for t, c in g.tags.value_counts().head(4).items()])
    rown = rs.groupby("project_code").tags.apply(lambda s: list(s)[:3]).to_dict()

clip = lambda x: 0 if pd.isna(x) else int(min(100, max(0, x)))
def why(x):
    o = []
    if x.slip_m >= 3: o.append(f"Commissioning date has already moved by {int(x.slip_m)} months")
    if pd.notna(x.months_left) and x.months_left < 0: o.append(f"Past its anticipated commissioning month by {int(-x.months_left)} months")
    elif pd.notna(x.months_left) and x.months_left <= 6:
        o.append(f"Commissioning is due in {int(x.months_left)} months" + (f" with only {x.fin_progress_FP:.0%} of the money spent" if x.fin_progress_FP < .8 else ""))
    if x.time_elapsed_TE > .9 and x.fin_progress_FP < .7: o.append(f"Time used ({x.time_elapsed_TE:.0%}) is far ahead of money spent ({x.fin_progress_FP:.0%})")
    if x.cost_over >= .2: o.append(f"Cost estimate is up {x.cost_over:.0%} from the original")
    return o or ["No strong warning signal in the data"]
newdate = lambda x: None if pd.isna(x.commissioning_anticipated) else str(pd.Period(x.commissioning_anticipated, "M") + int(x.ds))  # anticipated date plus the shift if it slips

hm = sorted(m for m in d.report_month.unique() if m >= "2024-04")
hist = d[d.report_month.isin(hm)].pivot_table(index="project_code", columns="report_month", values=["time_elapsed_TE", "fin_progress_FP"], aggfunc="first")
h = lambda c, col: [r(hist[col][m].get(c), 2) if m in hist[col] else None for m in hm]

P = []
for x in cur.sort_values("p", ascending=False).itertuples():
    sig = [clip(x.slip_m / 12 * 100), clip(x.gap / .5 * 100), clip(x.cost_over / .5 * 100), 100 if x.months_left < 0 else clip((12 - x.months_left) / 12 * 100)]
    P.append(dict(c=x.project_code, n=x.name, s=x.sector, a=x.agency, st=x.state, p=r(x.p), pp=int(x.pp), b=x.b, pc=r(x.pc), dm=r(x.dm, 1), ds=int(x.ds), nd=newdate(x),
                  cg=r(x.cost_over), sl=None if pd.isna(x.slip_m) else int(x.slip_m), ml=None if pd.isna(x.months_left) else int(x.months_left),
                  fp=r(x.fin_progress_FP), te=r(x.time_elapsed_TE), co=r(x.cost_original_cr, 1), ca=r(x.cost_anticipated_cr, 1), ex=r(x.cumulative_expenditure_cr, 1),
                  ro=nn(x.commissioning_original), ra=nn(x.commissioning_anticipated), ap=nn(x.date_of_approval), w=why(x), sig=sig,
                  hte=h(x.project_code, "time_elapsed_TE"), hfp=h(x.project_code, "fin_progress_FP"), sim=sim[x.project_code], rs=rown.get(x.project_code, []), ph=r(x.physical_progress_pct, 1), phe=int(isinstance(x.quality_flags, str) and "progress:estimated" in x.quality_flags)))

cnt = cur.b.value_counts()
sec = cur.groupby(["sector", "b"]).size().unstack(fill_value=0).reindex(columns=["red", "amber", "green"], fill_value=0)
sec = sec.assign(t=sec.sum(axis=1)).sort_values("t", ascending=False).head(8)
# every project that is not ongoing in the latest month: not scored, but it still gets a full report of how it went
d["est"] = d.quality_flags.fillna("").str.contains("progress:estimated")  # physical progress is a model estimate unless the report printed it
srt = d.sort_values(["report_month", "project_code"])
lastr = srt.groupby("project_code").last()  # last non-blank value of each column
reps = srt.groupby("project_code").report_month.agg(["first", "size"])
iv = lambda v, k=100: None if pd.isna(v) or not np.isfinite(v) else int(round(v * k))
midx = lambda m: (int(m[:4]) - 2010) * 12 + int(m[5:7]) - 1  # months since Jan 2010, keeps data.js small
def life(g):  # whole life of the project: at most 30 evenly spaced reports, always including the first and the last
    g = g.iloc[np.unique(np.linspace(0, len(g) - 1, min(len(g), 30)).round().astype(int))]
    return dict(m=[midx(m) for m in g.report_month], te=[iv(v) for v in g.time_elapsed_TE], fp=[iv(v) for v in g.fin_progress_FP], cg=[iv(v) for v in g.cost_over],
                sl=[iv(v, 1) for v in g.slip_m], ph=[iv(v, 1) for v in g.physical_progress_pct], phe=int(g.est.mean() > .5))
pastcodes = set(lastr.index[lastr.report_month != run])
hist = {c: life(g) for c, g in srt[srt.project_code.isin(pastcodes)].groupby("project_code")}
lastphe = srt.dropna(subset=["physical_progress_pct"]).groupby("project_code").est.last()
mm = lambda v: int(v[:4]) * 12 + int(v[5:7])
tx = lambda v: v if isinstance(v, str) else ""
def cgr(x):
    v = x.cost_anticipated_cr / x.cost_original_cr - 1 if x.cost_original_cr else np.nan
    return r(v) if np.isfinite(v) else None
past = []
for c, x in lastr[lastr.report_month != run].sort_values("report_month", ascending=False, kind="stable").iterrows():
    ro_, ra_ = x.commissioning_original, x.commissioning_anticipated
    past.append(dict(c=str(c), n=tx(x["name"]), s=tx(x.sector), a=tx(x.agency), st=tx(x.state), f=tx(x.project_final_status), fm=reps.loc[c, "first"], lm=x.report_month, nr=int(reps.loc[c, "size"]),
                     ro=nn(ro_), ra=nn(ra_), ap=nn(x.date_of_approval), co=r(x.cost_original_cr, 1), ca=r(x.cost_anticipated_cr, 1), ex=r(x.cumulative_expenditure_cr, 1),
                     fp=r(x.fin_progress_FP, 2), te=r(x.time_elapsed_TE, 2), sl=None if pd.isna(ro_) or pd.isna(ra_) else mm(ra_) - mm(ro_), cg=cgr(x),
                     ph=r(x.physical_progress_pct, 1), phe=int(lastphe.get(c, True)), h=hist[c]))
assert len(past) + len(cur) == d.project_code.nunique(), "every project must be in the dashboard"
out = dict(run=run, n=len(cur), past=past, counts={k: int(cnt.get(k, 0)) for k in ("red", "amber", "green")},
           sectors=[dict(s=i, **{k: int(v[k]) for k in ("red", "amber", "green")}) for i, v in sec.iterrows()],
           rules=rules, rsec=rsec, agencies=agencies, hm=hm, projects=P)
assert 0 <= cur.p.min() and cur.p.max() <= 1 and 0 <= cur.pc.min() and cur.pc.max() <= 1 and cur.ds.min() >= 0
assert sum(out["counts"].values()) == len(cur) == len(P) and all(p["nd"] or p["ra"] is None for p in P)
open("data.js", "w", encoding="utf-8").write("window.SANRAKSH=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";")
print(run, len(cur), "ongoing +", len(past), "completed or closed =", len(cur) + len(past), "projects |", out["counts"], "| trained on", W, len(tr), "rows")
for k, v in rules.items(): print("rule", k, v, "lift", round(v["rate"] / v["other"], 2))
print("agencies", len(agencies), {v: sum(a["v"] == v for a in agencies) for v in ("better", "as expected", "worse")}, "| rsec", len(rsec), "| own reasons", sum(1 for p in P if p["rs"]), "| sim0", P[0]["sim"])
print(cur[["p", "pc", "ds"]].describe(percentiles=[.5, .9]).round(3))
