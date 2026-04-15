# ML Finance Portfolio Roadmap
**From Tick Microstructure Paper to Career-Ready Portfolio**

> เป้าหมาย: สร้าง ML + Data + Finance portfolio ที่ใช้ Time Field Equation paper (v6) เป็น foundation
> Timeline: 7-10 เดือน | Effort: 10-20 ชม./สัปดาห์ | Investment: ~$0 (ไม่ต้องเทรดจริง)

---

## 📋 Table of Contents
1. [Why This Path](#why-this-path)
2. [The Big Picture](#the-big-picture)
3. [Paper v6 Architecture Mapping](#paper-v6-architecture-mapping)
4. [Layer 1: Foundation](#layer-1-foundation)
5. [Layer 2a: Batch Data Pipeline](#layer-2a-batch-data-pipeline)
6. [Layer 2b: Streaming Pipeline](#layer-2b-streaming-pipeline)
7. [Layer 3: ML Projects](#layer-3-ml-projects)
8. [Layer 4: MLOps + Presentation](#layer-4-mlops--presentation)
9. [Skill Gaps + Resources](#skill-gaps--resources)
10. [Success Metrics](#success-metrics)
11. [Common Pitfalls](#common-pitfalls)
12. [Weekly Checklist Template](#weekly-checklist-template)

---

## Why This Path

### ทำไมไม่เทรดด้วย $500 ตรงๆ?
- Paper ตัวเองบอก: `γ ≈ 0` (timing ไม่ทำนาย direction), R² price equation ต่ำ (0.003–0.22)
- Fee friction กิน edge: Bybit taker 0.055% × round trip × 100 trades/month = 11% of $500
- 70-90% ของ retail trader ขาดทุนใน 12 เดือนแรก
- Expected value: best case +$100/ปี สำหรับ 500 ชม. = $0.2/ชม.

### ทำไม ML Portfolio ดีกว่า?
- ✅ ไม่ต้องเสี่ยงเงิน
- ✅ ใช้ paper v6 เป็น research foundation
- ✅ ตรง skill cloud/data engineer
- ✅ KBTG + quant firm + fintech หา candidate แบบนี้
- ✅ Optionality สูง (ใช้ต่อได้ในหลาย role)

### ข้อได้เปรียบเฉพาะตัว
1. **Paper v6 ของตัวเอง** = domain depth ที่คนอื่นไม่มี
2. **Cloud/infra skill** = production-ready deployment
3. **Bybit WebSocket + Kafka pipeline** = data moat
4. **Bilingual (TH/EN)** = content engagement กับ Thai fintech community

---

## The Big Picture

```
┌─────────────────────────────────────────────────────────────┐
│                    GOAL: Portfolio ที่ขายได้                  │
│         (KBTG interview / Quant firm / Fintech role)        │
└─────────────────────────────────────────────────────────────┘
                              ▲
                              │
                    ┌─────────┴─────────┐
                    │     Layer 4       │
                    │  MLOps + Present  │
                    └─────────┬─────────┘
                              │ wraps around
        ┌─────────────────────┴─────────────────────┐
        │                                           │
   ┌────▼────┐                                 ┌────▼────┐
   │ Layer 3 │ ◄──────── built on ──────────── │Layer 2b │
   │   ML    │                                 │Streaming│
   │Projects │                                 │Pipeline │
   └────┬────┘                                 └────┬────┘
        │                                           │
        │                                      ┌────▼────┐
        │                                      │Layer 2a │
        │                                      │  Batch  │
        │                                      │Pipeline │
        │                                      └────┬────┘
        │                                           │
        └─────────────────┬─────────────────────────┘
                          │
                    ┌─────▼─────┐
                    │  Layer 1  │
                    │Foundation │
                    └───────────┘
```

### Timeline Overview

| Month | Focus | Key Deliverable |
|-------|-------|----------------|
| 1 | Foundation + Batch Pipeline (Layer 1 + 2a) | Repo skeleton + reproduce paper numbers + Parquet feature dataset |
| 2 | Project 1: Regime Classifier | Blog post + Streamlit demo |
| 3 | Project 2: Volatility Forecasting | Benchmark table + technical write-up |
| 4-5 | Project 3: α(t) Neural SDE | Publishable-quality report |
| 5 | Project 4: Crash Detection | Case study + anomaly detection showcase |
| 6-7 | Streaming Pipeline + Project 5: Integration (Layer 2b + MLOps) | Full dashboard + paper trading bot |
| 7+ | Polish + Apply | Interview-ready portfolio |

---

## Paper v6 Architecture Mapping

แผนผังเชื่อมแต่ละ section ของ paper กับ project/feature ใน roadmap:

| Paper Section | Key Finding | Maps To |
|---------------|-------------|---------|
| §3 Timing Equation | AR(2) with α₁=0.395 universal, α₂=0.094 | Layer 1 reproduction, Feature pipeline |
| §4 Physical Origin of α₁ | r(α₁, σᵣ) = -0.94, volatility-driven | Feature: `alpha_1`, `sigma_r` |
| §5 Three Memory Components | AR + oscillation + fractional (H ≈ 0.15) | Features: `mem_ar`, `mem_osc`, `mem_frac` |
| §7 Price Equation | R² = 0.003–0.22, η ≠ 0 only in crashes | Project 2 (regime-conditional), Project 4 |
| §8 ARCH Structure | a=0.15, b=0.07, volatility clustering | Project 2: Volatility Forecasting |
| §9 Regime Equation | SC₁₀₀ → β₁, r = -0.95 | Project 1: Regime Classifier |
| §10 Coupling Asymmetry | \|γ/β₁\| ≈ 10⁻³, direction universal | Feature: `gamma`, strategy design caveat |
| §11 Transfer Operator | λ₂(T) ≈ α₁, gap < 0.03 | Feature: `lambda_2`, Project 1 validation |
| §12 α(t) Dynamics | OU: θ=0.472, μ=0.347, σ=0.090 | Project 3: α(t) State-Space Model |
| §13 Crash Dynamics | R² rises ~2% → ~16%, momentum edge diluted on M1 | Project 4 (showcase, not tradeable) |
| §14 Field Classification | Type I (U-shape, N<300K) vs Type II (monotone, N>700K) | Project 1 sub-task, Feature: `field_type` |
| §15 Total Memory Conservation | α₁ + α₂ = 0.475, CV 9.5% | Feature: `alpha_sum`, anomaly detection |
| §15.2 XAU vs BTC | Same equations, σ₂/σ₁ = 0.24 (XAU) vs 0.56 (BTC) | Cross-market validation dataset |
| §16 Four-Level Hierarchy | microstructure → timing field → regime → price | Overall architecture design |
| §18 Strategy-Regime Interaction | RSI+SMA 72% in low-SC (magnitude, not direction) | Project 5 signal combiner |

### Paper Limitations (สิ่งที่ paper บอกว่าไม่ work)

รู้ข้อจำกัดและสื่อสารได้ = interview maturity:

1. **γ ≈ 0** — timing ไม่ทำนาย direction ของ price (Section 10)
2. **Price R² ต่ำ** (0.003–0.22) — price equation มี predictive power ต่ำมากใน normal regime (Section 7)
3. **Crash momentum edge diluted on M1 bars** — 31.8% edge at ±50 bars "not practically exploitable" (Section 13, Remark 3)
4. **RSI+SMA signal = magnitude, not direction** — 72% hit rate ใน low-SC regime ทำนายได้แค่ขนาด ไม่ใช่ทิศทาง (Section 18.1)
5. **α₁ + α₂ conservation ≠ exact** — empirical gap ระหว่าง Markov (α₁) กับ fractal (log) components vs AR(2) companion matrix prediction (Section 15, Remark 1)
6. **Field Type is a timescale property, not intrinsic** — Type II appears when fast Markov mode is too weak relative to slow mode (Section 14)

---

## Layer 1: Foundation
**Duration:** 1-2 สัปดาห์ | **Effort:** 20-40 ชม.

### 1.1 Development Environment

**Checklist:**
- [ ] Python 3.11+ environment (uv / poetry / conda)
- [ ] Docker + docker-compose setup
- [ ] VS Code / Cursor with proper extensions
- [ ] Git config + GitHub SSH keys
- [ ] pre-commit hooks (black, ruff, mypy)

**Recommended tooling:**
```
- uv (package manager - faster than pip/poetry)
- ruff (linter - replaces flake8/black)
- pytest + pytest-cov
- nbstripout (clean notebook outputs before commit)
```

### 1.2 Monorepo Structure

```
time-field-ml/
├── README.md                     # Project overview + how to run
├── pyproject.toml                # Dependencies + config
├── docker-compose.yml            # Local services (Kafka, Postgres)
├── .github/workflows/            # CI/CD
├── docs/
│   ├── paper_v6.pdf              # Original paper
│   ├── architecture.md           # System design
│   └── experiments/              # Experiment logs
├── src/
│   ├── data/                     # Ingestion + storage
│   ├── features/                 # Feature engineering (α₁, α₂, SC, etc.)
│   ├── models/                   # ML models
│   ├── backtest/                 # Walk-forward validation
│   ├── metrics/                  # Sharpe, Sortino, etc.
│   └── utils/
├── notebooks/
│   ├── 00_paper_reproduction/    # Verify paper numbers
│   ├── 01_eda/                   # Exploratory analysis
│   └── 02_experiments/           # Research notebooks
├── tests/
└── configs/                      # Hydra/YAML configs
```

### 1.3 Paper Reproduction (สำคัญมาก)

**Goal:** อธิบายทุกสมการใน paper ได้ และ implement ได้

**Equations to implement:**
- [ ] Eq. 1: Timing equation (AR(2) + |r|/σᵣ)
- [ ] Eq. 2: α₂ functional form (Hawkes excess)
- [ ] Eq. 3: Price equation
- [ ] Eq. 4: ARCH structure of η
- [ ] Eq. 5: SC₁₀₀ → β₁ relationship
- [ ] Eq. 6: α(t) Ornstein-Uhlenbeck
- [ ] Eq. 7: α₁ driver (σᵣ, spread)

**Sanity check values to reproduce:**
- α₁ mean = 0.395 (CV 7%)
- α₂ mean = 0.094 (CV 46%)
- α₁ + α₂ = 0.475 (CV 9.5%)
- r(SC₁₀₀, β₁) = -0.95
- Hurst H(τ) > 0.7

### 1.4 Skill Gap Assessment

| Topic | Self-assess 1-5 | Target | Study Resource |
|-------|-----------------|--------|----------------|
| Python advanced | ? | 4 | - |
| NumPy/Pandas | ? | 4 | - |
| Scikit-learn | ? | 4 | Hands-on ML (Géron) ch 1-4 |
| XGBoost/LightGBM | ? | 3 | Docs + examples |
| PyTorch basics | ? | 3 | fast.ai lesson 1-4 |
| Time-series | ? | 4 | Forecasting: Principles (Hyndman) |
| Financial metrics | ? | 4 | Advances in Fin ML ch 14 |
| Walk-forward validation | ? | 5 | Advances in Fin ML ch 7 |
| Kafka/streaming | ? | 4 | Strimzi docs |
| MLflow | ? | 3 | Official tutorial |
| FastAPI | ? | 3 | Official tutorial |

**Deliverable Layer 1:**
- Repo skeleton + CI passing
- Jupyter notebook reproducing 5+ key numbers from paper
- Self-assessment + study plan for gaps

---

## Layer 2a: Batch Data Pipeline
**Duration:** 2-3 สัปดาห์ | **Effort:** 20-40 ชม.

> **ทำไมแยก batch ก่อน?** Kafka + Flink + TimescaleDB full stack ใช้เวลานาน — เริ่มจาก batch pipeline
> ด้วย Parquet ก่อนเพื่อ unblock ML projects เร็วขึ้น แล้วค่อยเพิ่ม streaming ใน Layer 2b

### 2a.1 Architecture (Batch)

```
┌──────────┐    ┌─────────────┐    ┌──────────────┐
│  Bybit   │───▶│   Python    │───▶│   Parquet    │
│REST API /│    │  collector  │    │ symbol/date  │
│WebSocket │    │  (batch)    │    │   (local)    │
└──────────┘    └──────┬──────┘    └──────┬───────┘
                       │                  │
                       ▼                  ▼
                ┌──────────────┐   ┌──────────────┐
                │  Historical  │   │   Feature    │
                │  backfill    │   │  computation │
                │  (REST API)  │   │  (Polars)    │
                └──────────────┘   └──────────────┘
```

### 2a.2 Data Collection (Batch)

**Checklist:**
- [ ] Bybit WebSocket connector (tick trades + orderbook)
- [ ] Reconnection logic + backoff
- [ ] Multi-symbol support (XAUUSD, BTCUSDT เริ่มก่อน — ตาม paper)
- [ ] Save raw ticks to Parquet (partitioned by `symbol/date`)
- [ ] Historical backfill via REST API
- [ ] Duplicate detection + dedup

### 2a.3 Storage (Batch)

**Parquet files** partitioned by `symbol/date`:
- Compression: ZSTD
- Row group size: 1M rows
- Column statistics enabled

### 2a.4 Data Budget Estimate

| Item | Estimate | Note |
|------|----------|------|
| XAUUSD ticks/day | ~500K–2M | Paper: 3.67M across 7 sessions |
| BTCUSDT ticks/day | ~200K–1M | Paper: 200K–2.3M per session |
| Raw tick size | ~50 bytes/tick | timestamp, price, qty, side |
| Daily storage (2 symbols) | ~50–150 MB (Parquet+ZSTD) | ~1.5–4.5 GB/month |
| 1 month target | ~2–5 GB | Sufficient for ML projects |
| Feature dataset overhead | ~2x raw | Derived columns add ~100% |

**Cost: ~$0** — local storage is sufficient for this scale. S3 optional for backup.

### 2a.5 Feature Engineering Pipeline

**Core features (จาก paper):**
- [ ] `tau` (tick inter-arrival time)
- [ ] `r` (log returns)
- [ ] `sigma_r` (rolling volatility)
- [ ] `alpha_1` (AR(1) coefficient of τ, rolling 1000 ticks)
- [ ] `alpha_2` (AR(2) coefficient)
- [ ] `alpha_sum` = α₁ + α₂
- [ ] `SC_100` (sign-change rate, window=100)
- [ ] `beta_1` (sign-change regression slope, direct value — not just sign)
- [ ] `hurst` (R/S analysis, window=5000)
- [ ] `hawkes_excess` = AC(τ,2) - AC(τ,1)²
- [ ] `arch_sigma_sq` (conditional variance from ARCH: a=0.15, b=0.07)
- [ ] `vol_clustering` = AC(|η|, 1)
- [ ] `kurtosis_r` (excess kurtosis rolling)
- [ ] `gamma` (coupling asymmetry, |γ/β₁| ≈ 10⁻³ — §10)
- [ ] `lambda_2` (transfer operator 2nd eigenvalue, λ₂ ≈ α₁ — §11)
- [ ] `mem_ar` (AR memory component — §5)
- [ ] `mem_osc` (oscillation memory component, Δr — §5)
- [ ] `mem_frac` (fractional/long-memory component, H ≈ 0.15 — §5)

**Derived features:**
- [ ] Regime label (trending / reverting / neutral) based on β₁ sign
- [ ] Field type (Type I: U-shape, N<300K vs Type II: monotone, N>700K — §14)
- [ ] Tickvol quadrant (high/low SC × high/low tickvol)
- [ ] Memory state (α₁+α₂ relative to 0.475 baseline)
- [ ] Crash flag (R² spike + β₁ ≈ +0.40 instantaneous momentum — §13)

### 2a.6 Data Quality

**Must-have checks:**
- [ ] Gap detection (missing ticks > threshold)
- [ ] Outlier detection (r > 10σ)
- [ ] Timezone handling (all UTC internally)
- [ ] Duplicate detection
- [ ] Exchange downtime flagging

### 2a.7 Validation Against Paper

**Milestone:** รัน feature pipeline บน 1 session → ได้ตัวเลขใกล้ paper ±10%

**Deliverable Layer 2a:**
- Batch pipeline collecting tick data to Parquet
- ≥ 1 เดือน real data + historical backfill
- Feature dataset ready for ML (Polars-computed)
- Data quality checks passing

---

## Layer 2b: Streaming Pipeline
**Duration:** 2-3 สัปดาห์ | **Effort:** 20-40 ชม. | **When:** เริ่มหลัง Project 2 เสร็จ (ก่อน Project 5)

> Layer 2b เพิ่ม real-time capability เพื่อรองรับ Project 5 (Paper Trading Bot)
> ถ้ายังไม่ถึง Project 5 ข้ามไปก่อนได้

### 2b.1 Architecture (Streaming)

```
┌──────────┐    ┌────────┐    ┌─────────┐    ┌──────────────┐
│  Bybit   │───▶│ Kafka  │───▶│  Flink  │───▶│   Parquet    │
│WebSocket │    │(Strimzi│    │/Python  │    │   (S3/local) │
└──────────┘    │  k8s)  │    │workers  │    └──────────────┘
                └────────┘    └────┬────┘           │
                                   │                │
                                   ▼                ▼
                            ┌──────────┐    ┌──────────────┐
                            │TimescaleDB│   │  Feature     │
                            │(hot data) │   │  Store       │
                            └──────────┘    │(online+batch)│
                                            └──────────────┘
```

### 2b.2 Streaming Components

**Checklist:**
- [ ] Kafka producer with proper partitioning
- [ ] Schema registry (Avro/Protobuf)
- [ ] Latency monitoring
- [ ] TimescaleDB hypertables with time partitioning
- [ ] Continuous aggregates สำหรับ M1, M5, M15 bars
- [ ] Online feature computation (consistent with batch features)
- [ ] Feature store (online + offline parity)

**Deliverable Layer 2b:**
- Live streaming pipeline ingesting tick data
- TimescaleDB hot storage (last 7 days)
- Online feature store consistent with batch features
- Data quality dashboard (Grafana)

---

## Layer 3: ML Projects
**Duration:** 3-4 เดือน | **Effort:** 150-250 ชม.

### ⚠️ Universal Rules (ทุก project ต้องทำ)

1. **Walk-forward validation เท่านั้น** — ห้าม random split
2. **Baseline ก่อนเสมอ** — naive forecast, GARCH, logistic regression
3. **Include transaction costs** ใน backtest (Bybit fee 0.055%)
4. **Ablation study** — features อะไร matter จริง
5. **Error analysis** — เมื่อไหร่ model พัง
6. **Blog post** — ถ้าไม่เขียน = ไม่เกิด
7. **Reproducibility** — fixed seeds, version data, log everything

---

### 🎯 Project 1: Regime & Field Classifier
**Duration:** 3-4 สัปดาห์

**Problem:** ทำนาย regime (trending / reverting / neutral) และ field type จาก microstructure

#### 1A: Regime Classification

**Input features:** SC₁₀₀, α₁, α₂, β₁, |r|/σᵣ, AC(|η|,1), hurst, λ₂, gamma
**Label:** β₁ sign class (positive=trend, negative=revert, ~0=neutral)
**Task type:** Multi-class classification

**Models:**
- Baseline: Logistic Regression, Random Forest
- Main: XGBoost, LightGBM
- Stretch: Temporal Fusion Transformer

**Metrics:**
- Accuracy, Macro-F1 (imbalanced classes)
- Confusion matrix
- Per-regime precision/recall
- **Economic metric:** P&L if traded on prediction

#### 1B: Field Type Classification (จาก Paper §14)

**Problem:** จำแนก tick session เป็น Type I (U-shape) vs Type II (monotone)

**Input features:** N (tick count), tick rate, α₁, SC₁₀₀
**Label:** Field type (Type I: N < 300K, k ≈ 5-10 vs Type II: N > 700K, tick rate > 10K/s)
**Insight:** Type II = timescale property (fast Markov mode too weak) — ไม่ใช่ intrinsic market property
**Validation:** Paper confirms BTC also shows Type II on 2 sessions (200K and 2.3M ticks post gap-cleaning)

> **ทำไม sub-project นี้สำคัญ:** Field classification เป็น unique finding จาก paper ที่คนอื่นไม่มี
> แสดง domain depth ใน interview ได้ดี

**Deliverable:**
- GitHub repo with docs
- Blog post (Medium, ~1500 words)
- Streamlit app showing live regime + field type
- Comparison table (baseline vs best model)

---

### 🎯 Project 2: Volatility Forecasting
**Duration:** 3-4 สัปดาห์

**Problem:** ทำนาย σ(n+k) จาก ARCH structure — regime-conditional

**Why important:** Volatility มี edge จริง (ต่างจาก price) — ขายได้ใน options pricing, risk mgmt
**Key paper insight:** Price eq R² jumps from ~2% → ~16% during crashes (§7, §13) — model should be regime-aware

**Models:**
- Baseline: EWMA, GARCH(1,1), ARCH(2) from paper
- Main: LSTM, GRU
- Stretch: Temporal Fusion Transformer, N-BEATS

**Metrics:**
- QLIKE (proper scoring rule for variance)
- MSE on log(σ²)
- Hit rate on vol spikes (top 5% events)
- Realized vol regression R²

**Deliverable:**
- Repo + benchmark table (GARCH vs ML)
- Blog post comparing classical vs modern
- Interactive viz: predicted vol cone vs realized

---

### 🎯 Project 3: α(t) State-Space Model ⭐ (ที่ดีที่สุด)
**Duration:** 4-6 สัปดาห์

**Problem:** ประมาณ α(t) แบบ online ด้วย state-space models

**Why this is portfolio gold:**
- Combines classical (Kalman) + modern (Neural SDE)
- Publishable quality
- Paper มี OU parameters ให้แล้ว (θ=0.472, μ=0.347, σ=0.090)

**Models:**
- Baseline: Rolling AR(1) fit
- Classical: Kalman Filter with OU dynamics (pykalman)
- Modern: Particle Filter (particles library)
- Stretch: Neural SDE (torchsde) learning θ, μ, σ

**Metrics:**
- RMSE of filtered vs true α(t)
- Forecast accuracy at k=1,5,10 steps
- Coverage of prediction intervals

**Deliverable:**
- Technical report (10-15 pages, arXiv-quality)
- Repo with reproducible experiments
- Blog series (2-3 posts)

---

### 🎯 Project 4: Crash Detection (Anomaly Detection Showcase)
**Duration:** 3-4 สัปดาห์

**Problem:** Early warning before price dislocation (Session F pattern)

> **⚠️ Paper caveat (§13, Remark 3):** Crash momentum edge is **diluted on M1 bars** —
> 31.8% edge at ±50 bars is "not practically exploitable." Frame this project as an
> **anomaly detection / imbalanced classification showcase**, not a tradeable signal.
> Knowing and communicating this limitation = interview strength.

**Data:** Imbalanced (crashes rare) → demonstrates ML edge cases

**Models:**
- Baseline: Z-score of features
- Main: Isolation Forest, Autoencoder
- Time-series: ROCKET, InceptionTime
- Stretch: Contrastive learning

**Metrics:**
- **Precision@K** (not accuracy!)
- Lead time before event
- False positive rate per day

**Paper crash signatures (Session F, Jan 30):**
- 1,945,000 crash ticks, 28K ticks/sec
- β₁ ≈ +0.40 (instantaneous momentum), R² rises to ~16%
- Kurtosis: 9.81 (1.7× normal) — extreme fat tails
- AC(|r|) = +0.41 (vs +0.27 normal) — volatility clusters harder
- SC rate: 0.20 (same as trending Session D) — crash is microstructurally identical to a strong trend

**Deliverable:**
- Repo + case study of Jan 30 crash
- Blog post on imbalanced time-series + **honest discussion of exploitability limits**
- Live alerting demo

---

### 🎯 Project 5: Integrated Paper Trading Bot (Capstone)
**Duration:** 6-8 สัปดาห์

**Problem:** รวมทุก model → run on Bybit testnet

**Architecture:**
```
Live Feed → Features → [Regime Classifier]
                    → [Vol Forecaster] ──┐
                    → [Crash Detector]   │
                            │            ▼
                            ▼      Position Sizer
                    Signal Combiner → Order Router → Bybit Testnet
                            │
                            ▼
                     MLflow + Grafana
```

**Key components:**
- Model serving (FastAPI)
- Feature store (online + offline consistent) — **requires Layer 2b**
- Position sizing (Kelly criterion with regime awareness)
- Risk management (max DD, vol targeting)
- Performance tracking
- **Signal design caveat:** RSI+SMA 72% in low-SC predicts magnitude, not direction (§18.1) — position sizing must reflect this

**Metrics (paper trading, 3 months):**
- Sharpe, Sortino, Calmar
- Max drawdown
- Trade count (need 100+ for significance)
- Cost analysis (how much eaten by fees)

**Deliverable:**
- Full end-to-end system
- Live dashboard (public URL)
- Final blog post / video walkthrough
- Case study report

---

## Layer 4: MLOps + Presentation
**Duration:** 1-2 เดือน (overlap กับ Project 5) | **Effort:** 40-80 ชม.

### 4.1 MLOps Stack

**Experiment Tracking:**
- [ ] MLflow for all experiments
- [ ] Log: metrics, params, artifacts, data version
- [ ] Model registry with staging/prod tags

**Pipelines:**
- [ ] Feature pipeline (Airflow or Prefect)
- [ ] Training pipeline (scheduled retraining)
- [ ] Inference pipeline (real-time via FastAPI)

**Monitoring:**
- [ ] Model drift detection
- [ ] Data quality alerts
- [ ] Performance dashboards (Grafana)
- [ ] Prediction logs for offline analysis

**Deployment:**
- [ ] Docker images for each service
- [ ] Kubernetes manifests (local k3s or managed)
- [ ] Blue/green deployment strategy

### 4.2 Presentation Layer

**GitHub README quality:**
- [ ] Architecture diagram
- [ ] Motivation + problem statement
- [ ] Results table (with baseline comparison)
- [ ] Example outputs/screenshots
- [ ] Clear how-to-run instructions
- [ ] Link to blog posts
- [ ] Contact info

**Blog posts (Medium/Substack):**
- [ ] Post 1: "Building a Tick Data Pipeline for Finance ML"
- [ ] Post 2: "Regime Classification: Lessons from 6M Ticks"
- [ ] Post 3: "Volatility Forecasting: GARCH vs Deep Learning"
- [ ] Post 4: "Kalman Filters Meet Neural SDEs"
- [ ] Post 5: "Lessons from 3 Months of Paper Trading"

**LinkedIn:**
- [ ] Technical posts pulling from blog (weekly)
- [ ] Project announcements with visuals
- [ ] Engage with quant/ML Thailand community

**Portfolio website (optional):**
- [ ] Simple static site (GitHub Pages)
- [ ] Projects showcase
- [ ] About + CV

---

## Skill Gaps + Resources

### 📚 Books (priority order)

1. **Advances in Financial Machine Learning** — Marcos López de Prado
   - *Bible ของสาย finance ML*
   - Ch 2 (data), 7 (CV), 14 (backtest statistics) must-read
   
2. **Hands-on Machine Learning** — Aurélien Géron (3rd ed)
   - Practical ML fundamentals
   - Ch 1-10 for fundamentals, Ch 15-16 for RNN/Transformer

3. **Machine Learning for Asset Managers** — López de Prado
   - Shorter follow-up, focused on portfolio applications

4. **Forecasting: Principles and Practice** — Hyndman (free online)
   - https://otexts.com/fpp3/
   - Time-series fundamentals

### 🎓 Courses

- **fast.ai Practical Deep Learning** (ฟรี) — https://course.fast.ai/
- **Andrew Ng ML Specialization** (Coursera) — ถ้าต้องการ theory
- **QuantConnect Bootcamp** (ฟรี) — hands-on strategy building

### 📄 Papers to read

- **López de Prado: "The 7 Reasons Most ML Funds Fail"** (2018)
- **Gu, Kelly, Xiu: "Empirical Asset Pricing via ML"** (2020)
- **Zhang, Zohren, Roberts: "DeepLOB"** (2019)
- **Your own paper v6** — อ่านจนอธิบายทุกสมการได้

### 👥 Communities

- **r/quant** — Reddit
- **Twitter:** @macrocephalopod, @quantymacro, @KrisAbdelmessih, @AssetMacro
- **Thai Quant Discord** (ถ้ามี)
- **LinkedIn groups:** QuantNet, AI in Finance

### 🛠 Tools to master

| Tool | Purpose | Priority |
|------|---------|----------|
| Polars | Fast dataframes | High |
| PyArrow | Parquet I/O | High |
| MLflow | Experiment tracking | High |
| Hydra | Config management | Medium |
| Weights & Biases | Alt to MLflow | Medium |
| FastAPI | Model serving | High |
| Streamlit | Demos | High |
| DVC | Data versioning | Medium |

---

## Success Metrics

### After 6 Months, you should have:

- ✅ 1 foundation repo (data pipeline + features) — **public**
- ✅ 3-4 project repos — **public**
- ✅ 3-5 blog posts published
- ✅ 1 deep technical report (Project 3)
- ✅ 1 live demo (Streamlit or dashboard with public URL)
- ✅ LinkedIn updated + 10+ technical posts
- ✅ Can explain methodology in 30+ min interview
- ✅ (Bonus) 1 open-source contribution to a quant/ML library

### Measurable Career Outcomes

- [ ] KBTG Data Infrastructure offer
- [ ] OR: Quant firm interview request
- [ ] OR: Fintech senior role offer
- [ ] OR: Freelance contract (quant consulting)

### Intangibles (equally important)

- Deep understanding of market microstructure
- Production-grade ML engineering skills
- Ability to discuss trade-offs (not just parrot tutorials)
- Network of quant/fintech connections

---

## Common Pitfalls

### ⚠️ Technical Pitfalls

1. **Random train/test split**
   - ❌ `train_test_split(X, y, random_state=42)` with time-series
   - ✅ `TimeSeriesSplit` or custom walk-forward

2. **Feature leakage**
   - ❌ Normalize using full dataset mean/std
   - ✅ Fit scaler on train only, transform on test

3. **Survivorship bias**
   - ❌ Only analyzing current top coins
   - ✅ Include delisted assets in historical analysis

4. **Overfitting to backtest**
   - ❌ Tuning 50 hyperparameters on test set
   - ✅ Held-out validation, limit # of backtests

5. **Ignoring transaction costs**
   - ❌ Assume zero fees
   - ✅ Model: fee + spread + slippage + market impact

6. **Using accuracy for imbalanced data**
   - ❌ 95% accuracy on crash detection (base rate 95%)
   - ✅ Precision@K, PR-AUC, Matthews correlation

### ⚠️ Career/Process Pitfalls

1. **Perfect is enemy of done**
   - Ship Project 1 before starting Project 2
   - 80% done public > 100% done private

2. **No blog = no portfolio**
   - Recruiter ไม่อ่าน code, อ่าน writing
   - Every project needs at least 1 blog post

3. **Building in isolation**
   - Share WIP on Twitter/LinkedIn
   - Get feedback early

4. **Comparing to others**
   - Your edge = paper + Thai market + cloud skill
   - Don't try to clone @quantymacro

5. **Tunnel vision on trading**
   - Remember: goal is portfolio, not profit
   - Paper trading = sufficient for portfolio

---

## Weekly Checklist Template

### Every Week
- [ ] 10-20 hours focused work
- [ ] 1 PR merged (even if small)
- [ ] 1 notebook with findings
- [ ] Commit daily (shows consistency on GitHub)

### Every Month
- [ ] 1 blog post published
- [ ] 1 LinkedIn technical post
- [ ] Review progress vs roadmap
- [ ] Update resume with new skills/projects

### Every 3 Months
- [ ] Retrospective: what worked, what didn't
- [ ] Adjust next quarter's plan
- [ ] Share major milestone publicly
- [ ] Update portfolio site

---

## Decision Log (fill as you go)

| Date | Decision | Rationale | Outcome |
|------|----------|-----------|---------|
| YYYY-MM-DD | | | |

---

## Kill Criteria (when to stop/pivot)

Pivot if ANY of these hit:

- [ ] 2 months in, Layer 2 not complete → **simplify scope**
- [ ] Project 1 not shippable after 4 weeks → **smaller scope or different project**
- [ ] No one engages with 3 consecutive blog posts → **change writing style or topics**
- [ ] Feel burned out 3+ weeks → **take break, reassess goals**

Stop entirely if:
- [ ] Get KBTG offer (goal achieved!)
- [ ] Realize genuine interest is elsewhere (honest with self)

---

## Next Actions (START HERE)

Pick ONE to do this week:

1. **If energized:** Setup Layer 1 repo + reproduce 3 numbers from paper
2. **If cautious:** Read López de Prado Ch 7 (cross-validation) first
3. **If time-limited:** Start with Layer 2 refactor of existing Bybit pipeline
4. **If uncertain:** Write 1-page "why I'm doing this" document → share with 1 person for feedback

---

## Appendix: Paper v6 Key Results (quick reference)

### Core Parameters (XAUUSD, 7 sessions, 3.67M ticks)

| Concept | Value | Note |
|---------|-------|------|
| α₁ (universal) | 0.395 ± 0.027 | CV 7%, universal across all 7 sessions |
| α₂ | 0.094 | CV 46% |
| α₁ + α₂ | 0.475 | CV 9.5% (conservation law) |
| r(SC₁₀₀, β₁) | -0.95 | Regime order parameter |
| r(α₁, σᵣ) | -0.94 | α₁ driven by volatility |
| Hurst H(τ) | 0.72–0.86 | Long memory |
| Price eq. R² | 0.003–0.22 | Low predictability (rises to ~16% in crashes) |
| RSI+SMA low-SC | 72% | **Magnitude, not direction** |
| α(t) OU: θ | 0.472 | Half-life ≈ 1.1 steps ≈ 3 hours (per adaptive calibration) |
| α(t) OU: μ | 0.347 | Long-run mean |
| α(t) OU: σ | 0.090 | Noise does NOT drive α₁ |
| ARCH: a, b | 0.15, 0.07 | Volatility clustering |
| λ₂ (transfer op.) | ≈ α₁ | Gap < 0.03 across sessions |
| \|γ/β₁\| | ≈ 10⁻³ | Coupling asymmetry: direction universal, magnitude not |
| Memory: AR, osc, frac | H ≈ 0.15 | Three components (§5) |

### Cross-Market (BTCUSDT, 2 sessions, §15.2)

| Property | XAU | BTC | Note |
|----------|-----|-----|------|
| σ₂/σ₁ | 0.24 | 0.56 | BTC has weaker oscillation |
| α₁ | 0.395 | ~similar | Same equations apply |
| Hurst | similar | similar | Long memory preserved |
| Field Type II | Sessions F, H | 2 sessions | Same timescale property |

---

**Final Note:**

This roadmap is a living document. Update it as you learn.
The goal isn't to follow it perfectly — it's to have a north star
when you're deep in a bug at 11pm wondering why you started this.

Ship > perfect. Write > silent. Consistent > intense.

Good luck. 🚀# finantial-platform
