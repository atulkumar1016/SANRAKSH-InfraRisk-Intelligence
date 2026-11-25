@echo off
echo Setting up SANRAKSH environment...

py -3.12 -m venv .venv

call .venv\Scripts\activate

python -m pip install --upgrade pip

python -m pip install -r requirements.txt

python -m ipykernel install --user --name sanraksh --display-name "SANRAKSH (.venv)"

echo.
echo SANRAKSH setup completed.
pause