"""Unemployment Intelligence API. Every number is computed from the loaded datasets."""
import io, os, json, glob
import numpy as np, pandas as pd
from fastapi import FastAPI, UploadFile, File, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

app = FastAPI(title="Unemployment Intelligence API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
DS = {}  # name -> {"raw": df, "clean": df, "report": dict}
STD = ["date", "rate", "employed", "lfpr", "region", "area", "zone"]

r = lambda x: None if x is None or pd.isna(x) else round(float(x), 2)
rec = lambda df: json.loads(df.to_json(orient="records", date_format="iso"))
isstr = pd.api.types.is_string_dtype

def detect(df):
    """Map columns by name, then by values (Urban/Rural -> area, few-valued text -> zone)."""
    m = {}
    for c in df.columns:
        l = c.lower()
        if "date" in l: m.setdefault("date", c)
        elif "unemployment" in l: m.setdefault("rate", c)
        elif "employed" in l: m.setdefault("employed", c)
        elif "participation" in l: m.setdefault("lfpr", c)
        elif l in ("region", "state", "states"): m.setdefault("region", c)
    for c in df.columns:
        if c in m.values() or not isstr(df[c]) or c.lower() == "frequency": continue
        vals = set(df[c].dropna().str.lower().unique())
        if vals and vals <= {"urban", "rural"}: m.setdefault("area", c)
        elif 1 < len(vals) <= 8: m.setdefault("zone", c)
    return m

def process(name, raw):
    df = raw.copy(); df.columns = [str(c).strip() for c in df.columns]
    for c in df.columns:
        if isstr(df[c]): df[c] = df[c].str.strip()
    ops, n0 = [], len(df)
    missing = {c: int(v) for c, v in df.isna().sum().items()}
    blank = int(df.isna().all(axis=1).sum()); df = df.dropna(how="all")
    if blank: ops.append(f"Removed {blank} completely blank rows (reported, not silently dropped)")
    dups = int(df.duplicated().sum()); df = df.drop_duplicates()
    if dups: ops.append(f"Removed {dups} duplicate rows")
    ops.append("Trimmed whitespace in column names and text values")
    dtypes = {c: str(t) for c, t in df.dtypes.items()}
    m = detect(df); df = df.rename(columns={v: k for k, v in m.items()})
    for c in STD:
        if c not in df: df[c] = np.nan if c in ("rate", "employed", "lfpr") else None
    if "Frequency" in df: df["Frequency"] = df["Frequency"].replace({"M": "Monthly"}); ops.append("Standardised frequency labels")
    df["date"] = pd.to_datetime(df["date"], dayfirst=True, errors="coerce")
    bad_dates = int(df["date"].isna().sum())
    if bad_dates: ops.append(f"Dropped {bad_dates} rows with unreadable dates")
    df = df.dropna(subset=["date"])
    for c in ("rate", "employed", "lfpr"): df[c] = pd.to_numeric(df[c], errors="coerce")
    invalid = int(((df.rate < 0) | (df.rate > 100)).sum())
    if invalid: df.loc[(df.rate < 0) | (df.rate > 100), "rate"] = np.nan; ops.append(f"Set {invalid} out-of-range unemployment values to missing")
    zero = int((df.rate == 0).sum())
    df["year"], df["month"] = df.date.dt.year, df.date.dt.month
    df["period"] = np.where(df.year < 2020, "Pre-pandemic", np.where(df.year == 2020, "2020 (pandemic)", "Post-2020"))
    df = df.sort_values(["region", "date"]).reset_index(drop=True)
    rep = {"original_rows": n0, "cleaned_rows": len(df), "blank_rows": blank, "duplicates": dups, "missing_values": missing,
           "invalid_rates": invalid, "zero_rate_rows": zero, "unreadable_dates": bad_dates, "columns_detected": m,
           "dtypes": dtypes, "operations": ops, "date_min": str(df.date.min().date()), "date_max": str(df.date.max().date())}
    DS[name] = {"raw": raw, "clean": df, "report": rep}
    return rep

def read(name, content):
    if name.lower().endswith((".xlsx", ".xls")): return pd.read_excel(io.BytesIO(content))
    return pd.read_csv(io.BytesIO(content))

@app.on_event("startup")
def autoload():
    for p in sorted(glob.glob(os.path.join(DATA_DIR, "*.csv")) + glob.glob(os.path.join(DATA_DIR, "*.xlsx"))):
        n = os.path.splitext(os.path.basename(p))[0]
        with open(p, "rb") as f: process(n, read(p, f.read()))

def sel(req: Request):
    q = req.query_params
    name = q.get("ds") or next(iter(DS), None)
    if name not in DS: raise HTTPException(404, "No dataset loaded. Upload a CSV or Excel file first.")
    df = DS[name]["clean"]
    if q.get("region"): df = df[df.region.isin(q["region"].split(","))]
    if q.get("zone"): df = df[df.zone == q["zone"]]
    if q.get("area"): df = df[df.area == q["area"]]
    if q.get("start"): df = df[df.date >= q["start"]]
    if q.get("end"): df = df[df.date <= q["end"]]
    if q.get("year"): df = df[df.year == int(q["year"])]
    if q.get("month"): df = df[df.month == int(q["month"])]
    return name, df

def national(df):
    return df.groupby("date").agg(rate=("rate", "mean"), employed=("employed", lambda s: s.sum(min_count=1)), lfpr=("lfpr", "mean"))

@app.post("/api/upload")
async def upload(files: list[UploadFile] = File(...)):
    out = {}
    for f in files:
        try: out[f.filename] = process(os.path.splitext(f.filename)[0], read(f.filename, await f.read()))
        except Exception as e: raise HTTPException(400, f"Could not process {f.filename}: {e}")
    return {"datasets": list(DS), "reports": out}

@app.get("/api/datasets")
def datasets(): return {"datasets": list(DS)}

@app.get("/api/dataset/summary")
def summary(req: Request):
    name, df = sel(req); d = df.dropna(subset=["rate"])
    reg = d.groupby("region").rate.mean().sort_values()
    last = df[df.date == df.date.max()] if len(df) else df
    k = {"avg_rate": r(d.rate.mean()) if len(d) else None, "max_rate": r(d.rate.max()) if len(d) else None,
         "min_rate": r(d.rate.min()) if len(d) else None,
         "total_employed": r(last.employed.sum(min_count=1)) if len(df) else None,
         "avg_lfpr": r(df.lfpr.mean()) if df.lfpr.notna().any() else None,
         "regions": int(df.region.nunique()), "highest_region": reg.index[-1] if len(reg) else None,
         "lowest_region": reg.index[0] if len(reg) else None}
    full = DS[name]["clean"]
    opts = {"regions": sorted(full.region.dropna().unique()), "zones": sorted(full.zone.dropna().unique()),
            "areas": sorted(full.area.dropna().unique()), "years": sorted(int(y) for y in full.year.unique()),
            "date_min": str(full.date.min().date()), "date_max": str(full.date.max().date())}
    note = "Total employed is the sum across regions for the latest month in the selection; averages are unweighted means of rows."
    return {"dataset": name, "kpis": k, "options": opts, "report": DS[name]["report"], "kpi_note": note,
            "describe": json.loads(df[["rate", "employed", "lfpr"]].describe().round(2).to_json())}

@app.get("/api/dataset/rows")
def rows(req: Request):
    q = req.query_params; name, df = sel(req)
    if q.get("version") == "raw": df = DS[name]["raw"]
    if q.get("q"):
        s = q["q"].lower(); df = df[df.astype(str).apply(lambda c: c.str.lower().str.contains(s, regex=False)).any(axis=1)]
    if q.get("sort") in df.columns: df = df.sort_values(q["sort"], ascending=q.get("dir") != "desc")
    page, size = int(q.get("page", 1)), min(int(q.get("size", 15)), 200)
    return {"total": len(df), "columns": list(df.columns), "rows": rec(df.iloc[(page - 1) * size: page * size])}

@app.get("/api/unemployment/trends")
def trends(req: Request):
    name, df = sel(req); s = national(df).dropna(subset=["rate"])
    if s.empty: return {"empty": True, "message": "No unemployment data for this selection."}
    hi, lo = s.rate.idxmax(), s.rate.idxmin()
    by_year = rec(df.groupby("year").agg(rate=("rate", "mean"), lfpr=("lfpr", "mean")).round(2).reset_index())
    my = {int(y): [r(v) for v in g.groupby("month").rate.mean().reindex(range(1, 13))] for y, g in df.groupby("year")}
    heat = df.pivot_table(index="region", columns="date", values="rate", aggfunc="mean")
    notes = {"monthly": f"Average unemployment peaked in {hi:%b %Y} at {s.rate.max():.2f}% and was lowest in {lo:%b %Y} at {s.rate.min():.2f}%.",
             "yearly": "Yearly averages only compare the months available in each year, so partial years are not like-for-like.",
             "heatmap": "Darker cells are higher unemployment; gaps mean the region has no observation that month."}
    return {"series": rec(s.round(2).reset_index()), "by_year": by_year, "month_year": my, "notes": notes,
            "heatmap": {"regions": list(heat.index), "dates": [str(d.date()) for d in heat.columns],
                        "z": [[r(v) for v in row] for row in heat.values]}}

@app.get("/api/unemployment/regions")
def regions(req: Request):
    name, df = sel(req)
    g = df.groupby("region").agg(mean=("rate", "mean"), max=("rate", "max"), min=("rate", "min"), n=("rate", "count"),
                                 employed=("employed", "mean"), lfpr=("lfpr", "mean")).round(2)
    first = df.sort_values("date").groupby("region").rate.agg(lambda x: x.dropna().iloc[0] if x.notna().any() else np.nan)
    last = df.sort_values("date").groupby("region").rate.agg(lambda x: x.dropna().iloc[-1] if x.notna().any() else np.nan)
    g["change_first_to_last"] = (last - first).round(2)
    by_area = rec(df.groupby("area").rate.mean().round(2).reset_index()) if df.area.notna().any() else []
    return {"regions": rec(g.sort_values("mean", ascending=False).reset_index()), "by_area": by_area}

def covid_calc(df):
    d = df.dropna(subset=["rate"]); pre, dur, post = d[d.year < 2020], d[d.year == 2020], d[d.year > 2020]
    a = r(pre.rate.mean()) if len(pre) else None; b = r(dur.rate.mean()) if len(dur) else None
    pp = r(b - a) if a is not None and b is not None else None
    rel = r((b - a) / a * 100) if pp is not None and a else None
    dts = dur.groupby("date").rate.mean(); peak = {"date": f"{dts.idxmax():%b %Y}", "rate": r(dts.max())} if len(dts) else None
    t = pd.DataFrame({"pre": pre.groupby("region").rate.mean(), "during": dur.groupby("region").rate.mean()}).dropna()
    t["pp_change"] = t.during - t.pre; t["rel_change_pct"] = np.where(t.pre > 0, t.pp_change / t.pre * 100, np.nan)
    ns = national(df); emp = None
    if ns.employed.notna().any():
        e1, e2 = ns[ns.index.year < 2020].employed.mean(), ns[ns.index.year == 2020].employed.mean()
        if pd.notna(e1) and pd.notna(e2): emp = {"pre": r(e1), "during": r(e2), "rel_change_pct": r((e2 - e1) / e1 * 100)}
    notes = []
    if a is None: notes.append("This selection has no pre-2020 observations, so a before/during comparison is not possible. Select a dataset that includes 2019.")
    if not len(post): notes.append("No post-2020 observations exist, so recovery cannot be assessed.")
    notes.append("Periods follow calendar years: 2020 includes Jan-Feb, before India's March 2020 lockdown. Results show a temporal association, not proven causation.")
    return {"pre_avg": a, "during_avg": b, "pp_change": pp, "rel_change_pct": rel, "peak": peak, "post_avg": r(post.rate.mean()) if len(post) else None,
            "regional": rec(t.round(2).reset_index().sort_values("pp_change", ascending=False)), "employment": emp, "notes": notes,
            "timeline": rec(ns.rate.round(2).reset_index()), "by_period": rec(d.groupby("period").rate.mean().round(2).reset_index())}

@app.get("/api/covid/impact")
def covid(req: Request): return covid_calc(sel(req)[1])

def stats_calc(df):
    out = {}
    for c in ("rate", "employed", "lfpr"):
        s = df[c].dropna()
        if s.empty: continue
        q1, q3 = s.quantile(.25), s.quantile(.75); i = q3 - q1; mo = s.mode()
        out[c] = {k: r(v) for k, v in dict(mean=s.mean(), median=s.median(), mode=mo.iloc[0], std=s.std(), variance=s.var(), min=s.min(), q1=q1, q3=q3, max=s.max()).items()}
        out[c]["count"] = len(s); out[c]["outliers_iqr"] = int(((s < q1 - 1.5 * i) | (s > q3 + 1.5 * i)).sum())
    cols = [c for c in ("rate", "employed", "lfpr") if df[c].notna().sum() > 2]
    corr = df[cols].corr().round(3)
    d = df.dropna(subset=["rate"]); q1, q3 = d.rate.quantile(.25), d.rate.quantile(.75)
    outl = d[d.rate > q3 + 1.5 * (q3 - q1)].sort_values("rate", ascending=False).head(10)
    s = national(df).rate.dropna(); n = len(s); spikes, trend, seas = [], None, None
    if n > 2:
        dif = s.diff().dropna(); z = (dif - dif.mean()) / dif.std() if dif.std() else dif * 0
        spikes = [{"date": f"{k:%b %Y}", "change_pp": r(dif[k]), "z": r(z[k])} for k in z.abs().sort_values(ascending=False).head(3).index]
        slope = np.polyfit(range(n), s.values, 1)[0]; trend = {"slope_pp_per_month": r(slope), "direction": "rising" if slope > 0.05 else "falling" if slope < -0.05 else "flat"}
    span = (s.index.max().year - s.index.min().year) * 12 + s.index.max().month - s.index.min().month + 1 if n else 0
    if n >= 24 and span == n:
        from statsmodels.tsa.seasonal import seasonal_decompose
        dec = seasonal_decompose(s.values, period=12); seas = {"available": True, "seasonal": [r(x) for x in dec.seasonal[:12]]}
    else: seas = {"available": False, "message": f"Only {n} monthly observations are available. At least 24 consecutive months are needed to test for seasonality or decompose the series, so no seasonal pattern is claimed."}
    return {"descriptive": out, "correlation": {"labels": cols, "z": corr.values.tolist()}, "outliers": rec(outl[["region", "date", "rate"]]),
            "spikes": spikes, "trend": trend, "seasonality": seas,
            "explain": "Outliers use the 1.5xIQR rule. Correlation near +1/-1 means two measures move together/opposite; it does not show cause. A spike is a month-to-month change far from the usual change (|z| > 2 is unusual)."}

@app.get("/api/statistics")
def statistics(req: Request): return stats_calc(sel(req)[1])

@app.get("/api/visualizations")
def visualizations(req: Request):
    name, df = sel(req)
    p = df.groupby(["region", "date"]).agg(rate=("rate", "mean"), employed=("employed", lambda s: s.sum(min_count=1)), lfpr=("lfpr", "mean")).reset_index()
    p["period"] = np.where(p.date.dt.year < 2020, "Pre-pandemic", np.where(p.date.dt.year == 2020, "2020 (pandemic)", "Post-2020"))
    p["date"] = p.date.dt.strftime("%Y-%m-%d")
    return {"points": rec(p.round(2)), "has_employed": bool(p.employed.notna().any()), "has_lfpr": bool(p.lfpr.notna().any())}

def insights_calc(df):
    obs, d = [], df.dropna(subset=["rate"])
    if d.empty: return {"observed": ["No unemployment data for this selection."], "suggested": []}
    reg = d.groupby("region").rate.mean().sort_values()
    obs.append(f"{reg.index[-1]} has the highest average unemployment ({reg.iloc[-1]:.2f}%); {reg.index[0]} has the lowest ({reg.iloc[0]:.2f}%).")
    srt = d.sort_values("date"); ch = (srt.groupby("region").rate.last() - srt.groupby("region").rate.first()).dropna()
    if len(ch) and d.date.nunique() > 1:
        obs.append(f"Largest rise between each region's first and last observation: {ch.idxmax()} ({ch.max():+.2f} pp). Largest fall: {ch.idxmin()} ({ch.min():+.2f} pp).")
    st = stats_calc(df)
    if st["spikes"]: sp = st["spikes"][0]; obs.append(f"The biggest national month-to-month jump was in {sp['date']} ({sp['change_pp']:+.2f} pp).")
    cv = covid_calc(df)
    if cv["pp_change"] is not None: obs.append(f"Average unemployment moved from {cv['pre_avg']}% (before 2020) to {cv['during_avg']}% (2020): {cv['pp_change']:+.2f} percentage points, a {cv['rel_change_pct']:+.1f}% relative change. Peak 2020 month: {cv['peak']['date']} ({cv['peak']['rate']}%).")
    elif cv["peak"]: obs.append(f"Within 2020, average unemployment peaked in {cv['peak']['date']} at {cv['peak']['rate']}%. No pre-2020 baseline exists in this selection.")
    if cv["regional"]: top = cv["regional"][0]; obs.append(f"Largest regional increase vs the pre-2020 average: {top['region']} ({top['pp_change']:+.2f} pp).")
    ns = national(df).rate.dropna()
    if len(ns) > 3:
        drop = (ns.max() - ns.iloc[-1]); obs.append(f"The latest month ({ns.index[-1]:%b %Y}) is {drop:.2f} pp below the peak.")
    obs.append(st["seasonality"].get("message", "Seasonal profile computed from at least 24 months of data."))
    c = st["correlation"]
    if "employed" in c["labels"] and "lfpr" in c["labels"]:
        v = c["z"][c["labels"].index("employed")][c["labels"].index("lfpr")]; obs.append(f"Correlation between estimated employed and labour participation is {v:+.2f} (association only).")
    hi = ", ".join(reg.index[-3:][::-1])
    sug = [f"Regional employment support: prioritise the highest-unemployment regions found above ({hi}) for job-creation and public-works schemes.",
           "Skill development: pair training with local demand in regions where unemployment rose most.",
           "Youth employment: this data has no age breakdown, so any youth-targeted measure needs additional data.",
           "Vulnerable sectors: sector data is not in these files; use sector surveys before targeting support.",
           "Recovery programmes: monitor monthly data after 2020, which these files do not include."]
    return {"observed": obs, "suggested": sug, "disclaimer": "Observed findings come directly from the data. Suggested policies are ideas for discussion, not conclusions the data proves."}

@app.get("/api/insights")
def insights(req: Request): return insights_calc(sel(req)[1])

def report_text(name, df):
    i = insights_calc(df); rep = DS[name]["report"]
    L = [f"Unemployment Intelligence Report: {name}", f"Rows: {rep['original_rows']} original, {rep['cleaned_rows']} cleaned. Dates {rep['date_min']} to {rep['date_max']}.", "", "Observed findings"]
    L += [f"- {x}" for x in i["observed"]] + ["", "Suggested policies (not proven by the data)"] + [f"- {x}" for x in i["suggested"]]
    L += ["", *covid_calc(df)["notes"]]; return L

@app.get("/api/report")
def report(req: Request):
    name, df = sel(req); L = report_text(name, df)
    if req.query_params.get("format") == "pdf":
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
        from reportlab.lib.styles import getSampleStyleSheet
        buf, ss = io.BytesIO(), getSampleStyleSheet()
        SimpleDocTemplate(buf).build([Paragraph(x.replace("&", "&amp;") or " ", ss["Title"] if k == 0 else ss["BodyText"]) if x else Spacer(1, 8) for k, x in enumerate(L)])
        return Response(buf.getvalue(), media_type="application/pdf", headers={"Content-Disposition": "attachment; filename=report.pdf"})
    return {"lines": L}

@app.get("/api/dataset/download")
def download(req: Request):
    q = req.query_params; name, df = sel(req); kind = q.get("kind", "clean")
    if kind == "raw": out = DS[name]["raw"]
    elif kind == "stats": out = pd.DataFrame(stats_calc(df)["descriptive"]).T.reset_index(names="metric")
    elif kind == "covid": out = pd.DataFrame(covid_calc(df)["regional"])
    else: out = df
    return Response(out.to_csv(index=False), media_type="text/csv", headers={"Content-Disposition": f"attachment; filename={kind}.csv"})
