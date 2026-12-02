# SANRAKSH Prototype (v6)

A small working prototype of the four SIH26103 objectives, built to show how the system would work. It is deliberately small: the models learn from the last 2 years of reports only, and accuracy is not part of this prototype.

## How to open it

Double click `index.html`. No server, no internet, no install. The data is baked into `data.js`.

## Objectives and where they are

| Objective | What the prototype does | Where |
|---|---|---|
| 1. Predict risk early | Every ongoing project gets a delay risk, a date if it slips, and a cost-rise risk for the next 6 months | Predictions, project report |
| 2. Recommend recovery steps | Rule-based steps per project, each shown with how past projects like it behaved, plus the 40 most similar past projects and the delay reasons past reports gave for that sector | Suggestions, project report |
| 3. Fair agency scorecard | Each agency is compared with what the model expected for its own mix of projects, with plain rank and fair rank | Agencies |
| 4. Dashboard and assistant | Overview, sections, search, and an Ask page that answers plain-language questions from the data | Overview, Ask, header search |

## Pages

Overview, Predictions, Suggestions, Agencies, Ask, Projects, and a report for every one of the 4,461 projects on file (click any row). The Projects list has a "Completed or closed" filter. The header search finds a project by name, code, state, agency or sector. Enter shows all matches in the Projects list. Arrow keys plus Enter open one project.

## Ongoing vs completed projects

- **Ongoing (1,677 in the Mar 2025 run)**: scored, with predictions and suggestions. Every report has a "How much is done" card: money spent, time used, and physical progress (marked "as printed" or "estimated by a model", because the old reports do not print it).
- **Completed, deleted or frozen, dropped from the reports (2,784)**: no prediction is shown anywhere. The report shows how the project actually performed: final status, how far the date moved, cost growth, money and time used at the last report, and three charts over its life (progress, delay in months, cost growth in %), plus the schedule timeline. Charts use up to 30 evenly spaced reports.

## The predictions (next 6 months)

1. **Delay risk**: chance the anticipated commissioning date moves 3 or more months. High 50% or more, Medium 25% to 49%, Low under 25%.
2. **Date if it slips**: if the date does move, how many months projects like this usually move it. A separate model trained only on projects that slipped.
3. **Cost-rise risk**: chance the cost estimate goes up 5% or more.

Inputs: time and money progress, date history, cost change, sector, and four external series (WPI, USD to INR, labour cost, rainfall).

## Suggestions

Plain rules on a project's own numbers. Past projects (last 2 years) that matched each rule slipped (or saw cost rise) more often than the rest, and the page shows those two rates:

- Inspect the site within 30 days: due in 6 months with under 80% of the money spent
- Check the money flow: over 90% of time used with under 70% of the money spent
- Review the plan and contract: date already moved 12 months or more
- Review the cost increase: cost estimate up 20% or more
- Watch for a cost revision: cost-rise risk 10% or more
- Re-baseline the schedule: anticipated month already passed (housekeeping, no evidence line)
- Ask for a progress update: flagged but no rule fires

The old "money 30 points behind time" rule was dropped: past projects with that gap slipped no more often than others.

Delay reasons (land acquisition, clearances, contractor issues and so on) come from the text of past reports by keyword match. The fix written next to each reason is standard practice written by the team, not learned from the data.

## Rebuild the data

```
pip install pandas scikit-learn
python build_data.py SANRAKSH_Final_Dataset.csv SANRAKSH_Delay_Reasons.csv
```

Takes about 15 seconds. Fixed random seed. Refresh `index.html` afterwards.

## Limits

- Run month is Mar 2025, the latest month in the dataset, not today's date.
- Small recent training window on purpose. The real system would use the full history.
- Agency scorecard is one snapshot per project (Apr to Sep 2024), agencies with 10+ projects only, so small agencies can swing.
- Similar-project numbers and rule rates are patterns in past data, not proof that a step will work.
- The Ask page is keyword rules, not an LLM.
- Not built: land and forest clearance data, real LLM wording, export, dark mode.
