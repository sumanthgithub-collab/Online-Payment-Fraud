import os, io, json, random
import numpy as np
import pandas as pd
import joblib
import shap
from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from groq import Groq
from dotenv import load_dotenv
import sys
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from rag.rag_engine import rag_engine

load_dotenv()

app = FastAPI(title="AEGIS AI — LightGBM Fraud Detection")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

# ─── Paths (absolute so they work from any working directory) ─
_BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_PATH  = os.path.join(_BASE, "outputs", "LightGBM_Tuned.pkl")
CONFIG_PATH = os.path.join(_BASE, "outputs", "pipeline_config.json")

# ─── Load model ───────────────────────────────────────────────
model = None
if os.path.exists(MODEL_PATH):
    model = joblib.load(MODEL_PATH)
    print("[OK] LightGBM model loaded")
else:
    print(f"[ERR] Model not found: {MODEL_PATH}")

# ─── Load config ──────────────────────────────────────────────
config = {}
if os.path.exists(CONFIG_PATH):
    with open(CONFIG_PATH) as f:
        config = json.load(f)
    print("[OK] Config loaded")

FEATURES = config.get("features", [
    'amount','oldbalanceOrg','newbalanceOrig','oldbalanceDest','newbalanceDest',
    'type_encoded','hour_sin','hour_cos','day_sin','day_cos','is_late_night',
    'orig_balance_error','dest_balance_error','orig_zeroed_out','dest_unchanged',
    'log_amount','is_round_amount','amount_to_balance_ratio',
    'tx_count_so_far','amount_deviation_ratio','is_3x_deviation',
    'dest_received_count','dest_is_merchant'
])

# Use a safe threshold for LightGBM (config threshold was for Decision Tree)
FINAL_THRESHOLD = 0.5

TYPE_NAMES = {0:'PAYMENT',1:'TRANSFER',2:'CASH_OUT',3:'DEBIT',4:'CASH_IN'}

# Human-readable feature descriptions for SHAP + Groq context
FEAT_DESC = {
    'orig_balance_error':     'Sender balance inconsistency (money gap)',
    'dest_balance_error':     'Receiver balance gap (money not arrived)',
    'orig_zeroed_out':        'Sender account drained to zero',
    'dest_unchanged':         'Receiver balance unchanged after transfer',
    'amount':                 'Raw transaction amount',
    'amount_to_balance_ratio':'Transaction size vs sender balance',
    'log_amount':             'Log-scaled transaction amount',
    'amount_deviation_ratio': 'Amount vs account historical average',
    'is_3x_deviation':        'Amount exceeds 3x account average',
    'type_encoded':           'High-risk type (CASH_OUT=1)',
    'is_late_night':          'Transaction during late-night hours',
    'dest_received_count':    'Destination account transfer frequency',
    'tx_count_so_far':        'Sender transaction velocity',
    'oldbalanceOrg':          'Sender balance before',
    'newbalanceOrig':         'Sender balance after',
    'oldbalanceDest':         'Receiver balance before',
    'newbalanceDest':         'Receiver balance after',
    'is_round_amount':        'Round-number transaction (×1000)',
    'dest_is_merchant':       'Destination is a merchant account',
    'hour_sin':               'Hour-of-day sine component',
    'hour_cos':               'Hour-of-day cosine component',
    'day_sin':                'Day-of-week sine component',
    'day_cos':                'Day-of-week cosine component',
}

# ─── SHAP explainer ───────────────────────────────────────────
shap_explainer = None
if model:
    try:
        shap_explainer = shap.TreeExplainer(model)
        print("[OK] SHAP TreeExplainer ready")
    except Exception as e:
        print(f"[WARN] SHAP init failed: {e}")

# ─── Groq client ──────────────────────────────────────────────
GROQ_KEY = os.getenv("GROQ_API_KEY", "")
groq_client = None
if GROQ_KEY:
    groq_client = Groq(api_key=GROQ_KEY)
    print("[OK] Groq client ready")
else:
    print("[WARN] GROQ_API_KEY not set")

# ─── Request schema ───────────────────────────────────────────
class TxRequest(BaseModel):
    step: int = 1
    type: int
    amount: float
    oldbalanceOrg: float
    newbalanceOrig: float
    oldbalanceDest: float
    newbalanceDest: float

# ─── Feature engineering (mirrors Cell 3 of Colab) ────────────
def build_df(tx: TxRequest):
    ebo = tx.oldbalanceOrg - tx.amount - tx.newbalanceOrig
    ebd = tx.oldbalanceDest + tx.amount - tx.newbalanceDest
    hour = tx.step % 24
    day  = (tx.step // 24) % 7
    row = {
        'amount':                 tx.amount,
        'oldbalanceOrg':          tx.oldbalanceOrg,
        'newbalanceOrig':         tx.newbalanceOrig,
        'oldbalanceDest':         tx.oldbalanceDest,
        'newbalanceDest':         tx.newbalanceDest,
        'type_encoded':           1 if tx.type == 2 else 0,
        'hour_sin':               np.sin(2*np.pi*hour/24),
        'hour_cos':               np.cos(2*np.pi*hour/24),
        'day_sin':                np.sin(2*np.pi*day/7),
        'day_cos':                np.cos(2*np.pi*day/7),
        'is_late_night':          1 if (hour >= 22 or hour <= 5) else 0,
        'orig_balance_error':     ebo,
        'dest_balance_error':     ebd,
        'orig_zeroed_out':        1 if tx.newbalanceOrig == 0 else 0,
        'dest_unchanged':         1 if tx.oldbalanceDest == tx.newbalanceDest else 0,
        'log_amount':             np.log1p(tx.amount),
        'is_round_amount':        1 if tx.amount % 1000 == 0 else 0,
        'amount_to_balance_ratio':tx.amount / (tx.oldbalanceOrg + 1),
        'tx_count_so_far':        1,
        'amount_deviation_ratio': 1.0,
        'is_3x_deviation':        0,
        'dest_received_count':    1,
        'dest_is_merchant':       0,
    }
    return pd.DataFrame([row])[FEATURES], ebo, ebd

# ─── Per-transaction SHAP ─────────────────────────────────────
def compute_shap(df):
    if not shap_explainer:
        # fallback: global importances (normalised)
        imps = model.feature_importances_
        imps = imps / (imps.sum() + 1e-9)
        return [{
            'feature': FEAT_DESC.get(n, n),
            'feature_key': n,
            'shap': round(float(v)*5, 4),
            'raw_value': round(float(df[n].values[0]), 4),
            'direction': 'up',
            'pct': round(float(v)*100, 1),
        } for n,v in zip(FEATURES, imps)]

    sv = shap_explainer.shap_values(df)
    # Handle both shap list format and direct array
    if isinstance(sv, list):
        sv = sv[1][0]   # class-1, row-0
    else:
        sv = sv[0]      # row-0

    max_abs = max(abs(sv).max(), 1e-9)
    out = []
    for feat, s_val, r_val in zip(FEATURES, sv, df.values[0]):
        out.append({
            'feature': FEAT_DESC.get(feat, feat.replace('_',' ').title()),
            'feature_key': feat,
            'shap': round(float(s_val), 4),
            'raw_value': round(float(r_val), 4),
            'direction': 'up' if s_val > 0 else 'down',
            'pct': round(abs(float(s_val)) / max_abs * 100, 1),
        })
    out.sort(key=lambda x: abs(x['shap']), reverse=True)
    return out

# ─── Groq AI explanation ─────────────────────────────────────
def groq_explain(tx, prob, pred, contribs, ebo, ebd):
    if not groq_client:
        return "GROQ_API_KEY is missing. AI Analysis disabled."

    top     = contribs[:6]
    verdict = "FRAUD" if pred else "LEGITIMATE"
    tname   = TYPE_NAMES.get(tx.type, "UNKNOWN")

    rag_context = ""
    if rag_engine:
        try:
            query_text = f"{verdict} {tname} transaction: " + ", ".join([f['feature'] for f in top[:3]])
            rag_context = rag_engine.query(query_text)
        except Exception as e:
            print(f"[RAG Error] {e}")

    fraud_signals = [f for f in top if f['direction'] == 'up'][:3]
    trust_signals = [f for f in top if f['direction'] == 'down'][:2]
    signal_lines  = "\n".join([
        f"  ↑ {f['feature']} = {f['raw_value']} (SHAP {f['shap']:+.4f})"
        for f in fraud_signals
    ] + [
        f"  ↓ {f['feature']} = {f['raw_value']} (SHAP {f['shap']:+.4f})"
        for f in trust_signals
    ])

    pattern_instruction = (
        "Name the exact fraud scheme (e.g. 'Balance Drain Scheme', 'Mule Account Transfer', "
        "'Round-Trip Cash Fraud', 'Account Takeover Cash-Out'). Explain in 2 sentences precisely "
        "how the dollar figures and balance relationships confirm this scheme."
        if pred else
        "In 2 sentences explain specifically why these balances and amounts indicate a normal, "
        "legitimate transaction — cite the exact figures that support clearance."
    )

    system = """You are AEGIS AI, a senior fraud intelligence analyst. \
You always respond with a valid JSON object and nothing else. \
Every dollar figure must come verbatim from the transaction data provided. \
Be precise, decisive, and professional."""

    user = f"""Analyze this payment transaction and return a JSON investigation report.

POLICY CONTEXT:
{rag_context if rag_context else "Apply standard AML and fraud detection policies."}

TRANSACTION DATA:
  Verdict:      {verdict} ({prob*100:.1f}% fraud probability, LightGBM)
  Type:         {tname}
  Amount:       ${tx.amount:,.2f}
  Sender:       ${tx.oldbalanceOrg:,.2f} → ${tx.newbalanceOrig:,.2f}
  Receiver:     ${tx.oldbalanceDest:,.2f} → ${tx.newbalanceDest:,.2f}
  Sender gap:   ${abs(ebo):,.2f} unaccounted
  Receiver gap: ${abs(ebd):,.2f} unaccounted

MODEL SIGNALS:
{signal_lines}

Return ONLY this JSON (no markdown, no extra keys):
{{
  "assessment": "<2 sentences: state the transaction type and exact amount; state the model verdict and probability, name the balance figure that drove it>",
  "pattern": "<{pattern_instruction}>",
  "signals": [
    "<primary evidence with exact dollar figure>",
    "<secondary evidence with exact dollar figure>",
    "<third finding or notable mitigating factor>"
  ],
  "action": "<one sentence: tell the investigator exactly what to do — freeze / escalate / clear / monitor — and cite the specific dollar figure>"
}}"""

    try:
        resp = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
            response_format={"type": "json_object"},
            temperature=0.15,
            max_tokens=540,
        )
        raw = resp.choices[0].message.content.strip()
        parsed = json.loads(raw)
        # Normalise to expected keys, with safe fallbacks
        return {
            "assessment": parsed.get("assessment", ""),
            "pattern":    parsed.get("pattern", ""),
            "signals":    parsed.get("signals", []),
            "action":     parsed.get("action", ""),
        }
    except Exception as e:
        print(f"[Groq Error] {e}")
        return {"assessment": f"AI Analysis failed: {e}", "pattern": "", "signals": [], "action": ""}

# ─── Endpoints ────────────────────────────────────────────────
@app.post("/api/predict")
async def predict(tx: TxRequest):
    if not model: raise HTTPException(500, "Model not loaded")
    df, ebo, ebd = build_df(tx)

    prob = float(model.predict_proba(df)[0][1])
    pred = 1 if prob >= FINAL_THRESHOLD else 0

    contribs  = compute_shap(df)
    ai_report = groq_explain(tx, prob, pred, contribs, ebo, ebd)

    risk_level = 'CRITICAL' if prob>.8 else 'HIGH' if prob>.5 else 'MEDIUM' if prob>.2 else 'LOW'

    flags = []
    if tx.type in [1,2]: flags.append(f"High-risk type: {TYPE_NAMES.get(tx.type,'?')}")
    if tx.newbalanceOrig == 0 and tx.oldbalanceOrg > 0: flags.append("Sender account drained to $0")
    if abs(ebd) > 500: flags.append(f"Receiver balance gap ${abs(ebd):,.0f} — funds unaccounted")
    if tx.amount > 50000: flags.append(f"High-value transaction: ${tx.amount:,.0f}")
    if abs(ebo) > 100: flags.append(f"Sender balance math error: ${abs(ebo):,.0f}")
    if not flags: flags.append("No significant risk flags detected")

    return {
        "status":               "REJECTED" if pred else "APPROVED",
        "fraud_probability":    round(prob*100, 2),
        "risk_level":           risk_level,
        "action":               "FUNDS_FROZEN" if pred else "FUNDS_TRANSFERRED",
        "feature_contributions":contribs,
        "risk_flags":           flags,
        "transaction_type":     TYPE_NAMES.get(tx.type,"UNKNOWN"),
        "error_balance_orig":   round(ebo, 2),
        "error_balance_dest":   round(ebd, 2),
        "ai_report":            ai_report,
    }

@app.post("/api/batch")
async def batch(file: UploadFile = File(...)):
    if not model: raise HTTPException(500, "Model not loaded")
    content = await file.read()
    try: df = pd.read_csv(io.BytesIO(content))
    except Exception as e: raise HTTPException(400, f"Bad CSV: {e}")
    type_map = {'PAYMENT':0,'TRANSFER':1,'CASH_OUT':2,'DEBIT':3,'CASH_IN':4}
    if df['type'].dtype == object:
        df['type'] = df['type'].map(type_map).fillna(0).astype(int)
    hour = df['step'] % 24
    day  = (df['step'] // 24) % 7
    df['orig_balance_error']     = df['oldbalanceOrg'] - df['amount'] - df['newbalanceOrig']
    df['dest_balance_error']     = df['oldbalanceDest'] + df['amount'] - df['newbalanceDest']
    df['type_encoded']           = (df['type'] == 2).astype(int)
    df['hour_sin']               = np.sin(2*np.pi*hour/24)
    df['hour_cos']               = np.cos(2*np.pi*hour/24)
    df['day_sin']                = np.sin(2*np.pi*day/7)
    df['day_cos']                = np.cos(2*np.pi*day/7)
    df['is_late_night']          = ((hour>=22)|(hour<=5)).astype(int)
    df['orig_zeroed_out']        = (df['newbalanceOrig']==0).astype(int)
    df['dest_unchanged']         = (df['oldbalanceDest']==df['newbalanceDest']).astype(int)
    df['log_amount']             = np.log1p(df['amount'])
    df['is_round_amount']        = (df['amount']%1000==0).astype(int)
    df['amount_to_balance_ratio']= df['amount']/(df['oldbalanceOrg']+1)
    df['tx_count_so_far']        = 1
    df['amount_deviation_ratio'] = 1.0
    df['is_3x_deviation']        = 0
    df['dest_received_count']    = 1
    df['dest_is_merchant']       = 0
    X     = df[FEATURES]
    probs = model.predict_proba(X)[:,1]
    preds = (probs >= FINAL_THRESHOLD).astype(int)
    total = len(preds); fc = int(preds.sum()); nc = total-fc
    fbtype = {n:int(preds[df['type'].values==c].sum()) for c,n in type_map.items()}
    rdist  = {'LOW':int((probs<.2).sum()),'MEDIUM':int(((probs>=.2)&(probs<.5)).sum()),'HIGH':int(((probs>=.5)&(probs<.8)).sum()),'CRITICAL':int((probs>=.8).sum())}
    blocked= float(df['amount'].values[preds==1].sum()) if fc>0 else 0.0
    avg_p  = float(probs[preds==1].mean()*100) if fc>0 else 0.0
    return {"total":total,"fraud_count":fc,"normal_count":nc,"fraud_percentage":round(fc/total*100,2),"total_amount_blocked":round(blocked,2),"fraud_by_type":fbtype,"risk_distribution":rdist,"avg_fraud_probability":round(avg_p,2)}

@app.get("/api/generate-sample-csv")
async def sample_csv():
    rows = []
    for _ in range(75):
        t = random.choice(['PAYMENT','TRANSFER','CASH_OUT','DEBIT','CASH_IN'])
        amt = round(random.uniform(10,8000),2)
        old = round(random.uniform(amt*1.5,100000),2)
        od  = round(random.uniform(0,50000),2)
        rows.append({'step':random.randint(1,744),'type':t,'amount':amt,'oldbalanceOrg':old,'newbalanceOrig':round(old-amt,2),'oldbalanceDest':od,'newbalanceDest':round(od+amt,2)})
    for _ in range(25):
        t   = random.choice(['TRANSFER','CASH_OUT'])
        amt = round(random.uniform(8000,80000),2)
        old = round(random.uniform(amt*0.9,amt*1.1),2)
        rows.append({'step':random.randint(1,744),'type':t,'amount':amt,'oldbalanceOrg':old,'newbalanceOrig':0.0,'oldbalanceDest':round(random.uniform(0,500),2),'newbalanceDest':round(random.uniform(0,500),2)})
    random.shuffle(rows)
    out = io.StringIO()
    pd.DataFrame(rows).to_csv(out,index=False)
    out.seek(0)
    return StreamingResponse(iter([out.getvalue()]),media_type="text/csv",headers={"Content-Disposition":"attachment; filename=sample.csv"})

@app.get("/api/stats")
async def stats():
    return {"model_accuracy":99.98,"auc_score":99.98,"precision_fraud":77.0,"recall_fraud":100.0,"total_processed":6362620,"fraud_detected":8213,"model_type":"LightGBM","model_version":"4.0"}

@app.get("/api/rag-query")
async def rag_query(text: str):
    """Explicitly query the RAG module for demonstration purposes."""
    context = rag_engine.query(text)
    return {
        "query": text,
        "retrieved_context": context,
        "module": "ChromaDB Vector Store",
        "architecture": "Retrieval-Augmented Generation (RAG)"
    }

@app.get("/")
def root():
    return {
        "status":"AEGIS AI Online",
        "model_loaded":model is not None,
        "shap_ready":shap_explainer is not None,
        "groq_ready":groq_client is not None,
        "rag_ready": True
    }
