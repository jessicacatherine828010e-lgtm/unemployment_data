# Unemployment Intelligence
React + Vite + Tailwind + Plotly.js frontend, FastAPI + Pandas + statsmodels backend. Every figure is computed from the loaded files.

## Run
**Backend** (Python 3.10+): `cd backend && pip install -r requirements.txt && uvicorn main:app --reload --port 8000`
The two CSVs in `backend/data/` load automatically at startup. Upload more from the Overview page.
**Frontend** (Node 18+): `cd frontend && npm install && npm run dev`, then open http://localhost:5173 (`/api` is proxied to port 8000).

## API
POST /api/upload · GET /api/datasets · /api/dataset/summary · /api/dataset/rows · /api/dataset/download?kind=clean|raw|stats|covid · /api/unemployment/trends · /api/unemployment/regions · /api/covid/impact · /api/statistics · /api/visualizations · /api/insights · /api/report?format=pdf
All accept `ds`, `region` (comma list), `zone`, `area`, `start`, `end`, `year`, `month`.

## What the data shows (from inspection)
- Unemployment_in_India: 768 rows, 28 blank (740 real), May 2019 to Jun 2020, 28 regions, Urban/Rural split.
- Unemployment_Rate_upto_11_2020: 267 rows, Jan to Oct 2020, 27 regions, no Urban/Rural; its lat/long columns are swapped (not used).
- The files are analysed separately because one is split by Urban/Rural and the other is not. Only the first has a pre-2020 baseline, so the COVID comparison is N/A for the second.
- No post-2020 data and under 24 months in each file, so recovery and seasonality are reported as "insufficient data" rather than claimed.
