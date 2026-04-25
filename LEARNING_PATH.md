# Learning Path: Infrastructure Engineer → ML Finance
**สำหรับคนที่มาจาก Infra/DevOps และต้องการเข้าใจทุกสมการใน Paper v6**

> Profile: แข็งด้าน Docker, Kubernetes, Kafka, CI/CD, monitoring
> Gap: ML, statistics, stochastic math, finance domain
> Goal: เข้าใจ paper v6 ทุก equation, implement ได้, อธิบายใน interview ได้

---

## How to Use This Document

เอกสารนี้แบ่งเป็น **4 tracks** ที่เรียนคู่ขนานกัน:

```
┌──────────────────────────────────────────────────────┐
│              Track 4: Paper v6 Deep Dive             │
│          (integration layer — ties everything)       │
├────────────┬────────────────┬────────────────────────┤
│  Track 1   │    Track 2     │       Track 3          │
│   Math &   │    ML & Data   │    Finance Domain      │
│ Statistics │    Science     │                        │
└────────────┴────────────────┴────────────────────────┘
```

**แต่ละ phase มี:**
- 📖 Resources (หนังสือ, course, paper)
- 💻 Exercises (ลงมือทำ)
- ✅ Checkpoint (รู้ว่าพร้อมไปต่อเมื่อไหร่)
- ⏱ Estimated time

**กฎ:** อย่าข้าม checkpoint — แต่ละ phase สร้างจาก phase ก่อนหน้า

---

## Track 1: Math & Statistics
**ทำไม:** ทุก equation ใน paper ต้องการ foundation ทาง math — ถ้าข้ามจะอ่าน paper ไม่ออก

---

### Phase 1.1: Probability & Statistics Foundations
**⏱ 2-3 สัปดาห์ | 15-25 ชม.**

**สิ่งที่ต้องรู้:**
- Random variables, PDF, CDF, expectation, variance
- Normal, log-normal, power-law distributions
- Conditional probability, Bayes' theorem
- Law of large numbers, central limit theorem
- Hypothesis testing (t-test, p-value, confidence intervals)
- Maximum likelihood estimation (MLE)

**ทำไมต้องรู้สำหรับ paper:**
- α₁, α₂ ประมาณด้วย regression (ต้องเข้าใจ estimation)
- R² ใน price equation ต้องตีความถูก (0.003 ≠ "model ไม่ดี" เสมอไป)
- CV (coefficient of variation) ใช้ทั้ง paper: CV 7% สำหรับ α₁ = universal
- Kurtosis 9.81 ใน crash (vs 3 สำหรับ normal) ต้องรู้ว่า fat tails คืออะไร

**📖 Resources:**
1. **"Think Stats" — Allen Downey** (ฟรี: https://greenteapress.com/thinkstats2/)
   - เขียนสำหรับ programmer, ใช้ Python ตลอด
   - Ch 1-9 ครอบคลุมทั้งหมดข้างบน
2. **Khan Academy: Statistics & Probability** (ฟรี)
   - ใช้เสริมถ้าอ่าน Think Stats แล้วยังไม่เข้าใจ concept ไหน
3. **3Blue1Brown: "But what is a normal distribution?"** (YouTube)
   - Visual intuition สำหรับ distributions

**💻 Exercises:**
- [ ] Generate 10,000 random samples จาก normal distribution → plot histogram → verify μ, σ
- [ ] Simulate coin flips → show law of large numbers converging
- [ ] Compute kurtosis ของ normal vs t-distribution → เข้าใจ fat tails
- [ ] Given α₁ = [0.395, 0.441, 0.385, 0.396, 0.401, 0.401, 0.372] (จาก paper Table 2) → compute mean, std, CV → verify CV ≈ 7%
- [ ] Implement MLE สำหรับ estimating μ, σ ของ normal distribution from data

**✅ Checkpoint:**
- [ ] อธิบายได้ว่า "CV 7%" หมายความว่า α₁ แทบไม่เปลี่ยนข้าม session
- [ ] อธิบายได้ว่า kurtosis > 3 บอกอะไรเกี่ยวกับ tail risk
- [ ] Implement MLE ได้เอง ไม่ต้องพึ่ง scipy.stats
- [ ] อธิบาย p-value กับ confidence interval ให้คนอื่นฟังรู้เรื่อง

---

### Phase 1.2: Linear Regression & Autocorrelation
**⏱ 2-3 สัปดาห์ | 15-25 ชม.**

**สิ่งที่ต้องรู้:**
- Simple & multiple linear regression (OLS)
- R², adjusted R², residual analysis
- Autocorrelation function (ACF), partial autocorrelation (PACF)
- Autoregressive models: AR(1), AR(2)
- Lag operators
- Stationarity (what it means, why it matters)

**ทำไมต้องรู้สำหรับ paper:**
- **Eq. 1 (Timing equation) = AR(2):** τ(n+1) = α₁τ(n) + α₂τ(n-1) + β·|r|/σᵣ + c + ε
- α₁, α₂ คือ AR coefficients — ต้องเข้าใจว่า estimate ยังไง ตีความยังไง
- R² ของ price equation (0.003–0.22) ต้องรู้ว่า low R² ≠ useless
- AC(τ,1), AC(τ,2) ใช้ใน hawkes_excess = AC(τ,2) - AC(τ,1)²
- AC(|η|,1) = volatility clustering measure

**📖 Resources:**
1. **"Introduction to Statistical Learning" (ISLR)** — James, Witten, Hastie, Tibshirani (ฟรี: https://www.statlearning.com/)
   - Ch 3: Linear Regression (ทั้ง chapter)
2. **Hyndman "Forecasting: Principles and Practice"** (ฟรี: https://otexts.com/fpp3/)
   - Ch 8.1-8.5: AR models, ACF, stationarity
   - Ch 9.1-9.4: ARIMA (ส่วน AR)
3. **"Think DSP" — Allen Downey** (ฟรี) — Ch 2: autocorrelation intuition

**💻 Exercises:**
- [ ] Implement OLS regression from scratch (ไม่ใช้ sklearn) → verify กับ sklearn
- [ ] Generate AR(1) process with α₁ = 0.395 → plot ACF → observe exponential decay
- [ ] Generate AR(2) process with α₁ = 0.395, α₂ = 0.094 → compare ACF กับ AR(1)
- [ ] Compute ACF of real tick inter-arrival times → compare กับ paper's values
- [ ] Implement rolling AR(1) fit (window=1000) → plot α₁(t) over time → observe ว่ามันเปลี่ยน
- [ ] Plot residuals of AR(2) fit → check ว่า stationary หรือไม่

**✅ Checkpoint:**
- [ ] อธิบาย Eq. 1 ได้ทุก term: α₁τ(n) คือ memory, α₂τ(n-1) คือ oscillation, β·|r|/σᵣ คือ external driver
- [ ] ดู ACF plot แล้วบอกได้ว่า process เป็น AR order เท่าไหร่
- [ ] Implement AR(2) estimation ด้วย OLS ได้เอง
- [ ] อธิบายได้ว่าทำไม R² = 0.003 ใน price equation ไม่ได้แปลว่า model ไร้ค่า (structural insight vs prediction)

---

### Phase 1.3: ARCH/GARCH & Volatility Modeling
**⏱ 2-3 สัปดาห์ | 15-25 ชม.**

**สิ่งที่ต้องรู้:**
- Conditional variance vs unconditional variance
- ARCH(q) model
- GARCH(p,q) model
- Volatility clustering (why returns aren't i.i.d.)
- EWMA (exponentially weighted moving average)
- Log-returns vs simple returns

**ทำไมต้องรู้สำหรับ paper:**
- **Eq. 4 (ARCH structure):** σ²(n) = σ̄² + a·η²(n-1) + b·η²(n-2) where a=0.15, b=0.07
- Paper's volatility clustering measure: AC(|η|,1)
- Price noise η has ARCH structure → Project 2 (Volatility Forecasting) ทั้งหมด
- Session F crash: AC(|η|) spikes to 0.41 (vs 0.27 normal)

**📖 Resources:**
1. **"Options, Futures, and Other Derivatives" — John Hull**
   - Ch 23: Estimating Volatilities and Correlations (EWMA + GARCH)
   - ถ้าไม่อยากซื้อ → มี lecture slides ฟรีจาก Hull's website
2. **Kevin Sheppard's "Financial Econometrics Notes"** (ฟรี)
   - https://www.kevinsheppard.com/teaching/mfe/notes/
   - Ch 5: ARCH/GARCH (thorough, with Python code)
3. **arch library documentation** (Python)
   - https://arch.readthedocs.io/ — practical implementation guide

**💻 Exercises:**
- [ ] Plot |returns| ของ XAUUSD tick data → observe clustering visually
- [ ] Compute AC(|η|,1) → verify ≈ 0.27 (normal) ตาม paper
- [ ] Implement ARCH(2) from scratch: given η series, estimate a=0.15, b=0.07
- [ ] Fit GARCH(1,1) ด้วย `arch` library → compare กับ paper's ARCH(2)
- [ ] Generate synthetic data จาก ARCH(2) with a=0.15, b=0.07 → verify clustering appears
- [ ] Plot conditional variance σ²(t) over time → identify crash session F

**✅ Checkpoint:**
- [ ] อธิบาย Eq. 4 ได้ และอธิบายว่าทำไม a + b < 1 ถึงสำคัญ (stationarity)
- [ ] อธิบายความแตกต่างระหว่าง ARCH(2) ของ paper กับ GARCH(1,1) มาตรฐาน
- [ ] ดู AC(|η|) แล้วบอกได้ว่า regime ปกติ vs crash
- [ ] Implement ARCH(2) estimation ได้ ไม่ใช้ library

---

### Phase 1.4: Hurst Exponent & Long Memory
**⏱ 1-2 สัปดาห์ | 10-15 ชม.**

**สิ่งที่ต้องรู้:**
- Self-similar processes
- Hurst exponent H: H = 0.5 (random walk), H > 0.5 (persistent), H < 0.5 (anti-persistent)
- R/S (rescaled range) analysis
- Fractional Brownian motion
- DFA (detrended fluctuation analysis)

**ทำไมต้องรู้สำหรับ paper:**
- Hurst H(τ) = 0.72–0.86 → tick inter-arrival times มี **long memory**
- Memory component fractional H ≈ 0.15 (§5) — one of the three memory components
- Long memory means τ ไม่ใช่ Markov — past ticks มีผลไกลกว่า AR(2) จะจับได้

**📖 Resources:**
1. **"Fractal Market Hypothesis" — Edgar Peters** — Ch 3-5: Hurst exponent in finance
2. **Mandelbrot & Hudson "The (Mis)behavior of Markets"** — intuitive introduction to fractals in finance
3. **Hyndman "Measuring Long Memory"** — short paper, practical R/S and DFA guide
4. **nolds library** (Python) — https://github.com/CSchoel/nolds — R/S implementation

**💻 Exercises:**
- [ ] Implement R/S analysis from scratch → compute H for white noise → verify H ≈ 0.5
- [ ] Compute H for tick inter-arrival times (τ) → verify H ∈ [0.72, 0.86] ตาม paper
- [ ] Generate fractional Brownian motion with H = 0.8 → verify R/S gives back ≈ 0.8
- [ ] Compare H ของ τ across sessions → see if H is session-dependent
- [ ] Implement DFA → compare กับ R/S result

**✅ Checkpoint:**
- [ ] อธิบายได้ว่า H = 0.78 หมายความว่า tick timing มี persistence — ticks ที่ถี่ตามด้วยถี่ ห่างตามด้วยห่าง
- [ ] อธิบายได้ว่าทำไม long memory ทำให้ AR(2) จับ dynamics ได้ไม่หมด (ต้องมี fractional component)
- [ ] Implement R/S analysis ได้เอง

---

### Phase 1.5: Stochastic Calculus & Ornstein-Uhlenbeck
**⏱ 3-4 สัปดาห์ | 25-35 ชม.**

**สิ่งที่ต้องรู้:**
- Brownian motion (Wiener process)
- Itô's lemma
- Stochastic differential equations (SDEs)
- Ornstein-Uhlenbeck (OU) process: dx = θ(μ - x)dt + σ_α dW
- Mean-reversion: θ (speed), μ (long-run mean), σ (noise)
- Half-life = ln(2)/θ
- Euler-Maruyama discretization (simulating SDEs)
- Fokker-Planck equation (optional but powerful)

**ทำไมต้องรู้สำหรับ paper:**
- **Eq. 6: α(t) Ornstein-Uhlenbeck** — the crown jewel of the paper
  - dx = θ(μ - x)dt + σ_α dW
  - θ = 0.472, μ = 0.347, σ_α = 0.090
  - Half-life ≈ ln(2)/0.472 ≈ 1.1 steps ≈ 3 hours
- This is what Project 3 (α(t) State-Space Model) is entirely about
- Neural SDE (torchsde) ต้องเข้าใจ SDE ก่อน

**📖 Resources:**
1. **"Stochastic Calculus for Finance II" — Steven Shreve**
   - Ch 3: Brownian Motion
   - Ch 4: Stochastic Calculus (Itô's lemma)
   - *หนักมาก* — อ่าน Chapter 3-4 ก็พอ ไม่ต้องจบเล่ม
2. **"Applied Stochastic Differential Equations" — Särkkä & Solin** (ฟรี)
   - https://users.aalto.fi/~ssarkka/pub/sde_book.pdf
   - Ch 1-4: SDE foundations, Ch 6: OU process
   - เหมาะกว่า Shreve สำหรับ applied work
3. **3Blue1Brown-style:** "Stochastic Calculus — An Introduction (for quants)" (YouTube search)
4. **torchsde documentation** — https://github.com/google-research/torchsde

**💻 Exercises:**
- [ ] Simulate Brownian motion → plot 100 paths → observe sqrt(t) scaling
- [ ] Implement Euler-Maruyama discretization for generic SDE
- [ ] Simulate OU process with paper's params (θ=0.472, μ=0.347, σ=0.090) → plot paths
- [ ] Verify mean-reversion: start at x₀ = 0.5 → observe convergence to μ = 0.347
- [ ] Compute theoretical stationary distribution: N(μ, σ²/2θ) → compare กับ simulated histogram
- [ ] Fit OU parameters from synthetic data → verify recovery of θ, μ, σ
- [ ] Fit OU parameters from real α(t) series → compare กับ paper's values
- [ ] Implement Itô's lemma for f(x) = x² → verify analytically

**✅ Checkpoint:**
- [ ] อธิบาย Eq. 6 ได้ทุก term: θ(μ-x) = pull toward mean, σ_α dW = random noise
- [ ] อธิบายได้ว่า half-life 3 ชม. หมายความว่า α₁ "forgets" disturbances ใน ~3 ชม.
- [ ] อธิบายได้ว่าทำไม σ_α = 0.090 "does not drive α₁" (noise เล็กเทียบกับ mean-reversion)
- [ ] Simulate OU process ได้ และ fit parameters จาก data ได้
- [ ] อธิบาย Euler-Maruyama ให้คนอื่นฟังรู้เรื่อง

---

### Phase 1.6: Hawkes Processes
**⏱ 1-2 สัปดาห์ | 10-15 ชม.**

**สิ่งที่ต้องรู้:**
- Point processes (events in continuous time)
- Poisson process (constant intensity)
- Hawkes process (self-exciting: events trigger more events)
- Intensity function: λ(t) = μ + Σ α·e^(-β(t-tᵢ))
- Branching ratio: α/β (subcritical if < 1)
- Relationship to tick clustering

**ทำไมต้องรู้สำหรับ paper:**
- **Eq. 2: α₂ functional form** — Hawkes excess = AC(τ,2) - AC(τ,1)²
- Tick arrivals are self-exciting: one trade triggers a burst of trades
- α₂ captures the oscillation/excess clustering beyond simple AR(1) memory
- Hawkes processes explain why τ has long memory (H > 0.5)

**📖 Resources:**
1. **"An Introduction to Hawkes Processes" — Laub, Taimre, Pollett** (ฟรี)
   - Short monograph, ~50 pages, covers everything needed
2. **Bacry, Mastromatteo, Muzy: "Hawkes processes in finance"** (2015) — key review paper
3. **tick library** (Python) — https://x-datainitiative.github.io/tick/
4. **hawkeslib** (Python) — simpler alternative

**💻 Exercises:**
- [ ] Simulate Poisson process → plot events → verify exponential inter-arrival times
- [ ] Simulate Hawkes process → observe burst/clustering behavior
- [ ] Compute AC(τ,1), AC(τ,2) from Hawkes simulated data → compute hawkes_excess
- [ ] Compute hawkes_excess from real tick data → compare กับ paper's α₂ relationship
- [ ] Fit Hawkes model to real tick data → estimate branching ratio

**✅ Checkpoint:**
- [ ] อธิบายได้ว่า "self-exciting" หมายความว่าอะไรใน context ของ tick data
- [ ] อธิบาย Eq. 2 (hawkes excess) ได้ว่า measure อะไร
- [ ] อธิบายได้ว่าทำไม Hawkes process ทำให้ H > 0.5 (long memory from clustering)

---

### Phase 1.7: Kalman Filters & Particle Filters
**⏱ 2-3 สัปดาห์ | 20-30 ชม.**

**สิ่งที่ต้องรู้:**
- State-space models: hidden state + observation
- Kalman filter: predict → update cycle (for linear Gaussian systems)
- Extended Kalman filter (EKF) for nonlinear systems
- Particle filter (Sequential Monte Carlo) — for arbitrary distributions
- Relationship between Kalman filter and OU process

**ทำไมต้องรู้สำหรับ paper:**
- Project 3: ประมาณ α(t) แบบ online
- α(t) follows OU (§12) → state-space model ที่ state = α(t), observation = τ(n)
- Kalman filter = classical approach (pykalman)
- Particle filter = handles non-Gaussian noise (particles library)
- Neural SDE = modern replacement ที่ learn dynamics from data

**📖 Resources:**
1. **"Kalman and Bayesian Filters in Python" — Roger Labbe** (ฟรี)
   - https://github.com/rlabbe/Kalman-and-Bayesian-Filters-in-Python
   - Best resource — written for programmers, Jupyter notebooks
   - Ch 1-8 สำหรับ Kalman, Ch 12 สำหรับ Particle Filters
2. **Särkkä "Bayesian Filtering and Smoothing"** (ฟรี draft)
   - More mathematical, use as reference
3. **pykalman** docs — https://pykalman.github.io/
4. **particles** library — https://github.com/nchopin/particles

**💻 Exercises:**
- [ ] Implement 1D Kalman filter from scratch → track a random walk with noisy observations
- [ ] Set up state-space model: state = α(t) with OU dynamics, observation = τ(n) with AR(2)
- [ ] Run Kalman filter on synthetic OU data → verify it recovers the hidden state
- [ ] Run Kalman filter on real α(t) data → compare filtered vs rolling AR(1) estimate
- [ ] Implement particle filter → compare กับ Kalman filter result
- [ ] Measure: RMSE of filtered vs "true" α(t) at k=1, 5, 10 steps ahead

**✅ Checkpoint:**
- [ ] อธิบาย predict-update cycle ของ Kalman filter ได้
- [ ] อธิบายได้ว่าทำไม Kalman filter เหมาะกับ OU process (linear + Gaussian)
- [ ] อธิบายได้ว่าเมื่อไหร่ต้องใช้ particle filter แทน Kalman (non-Gaussian noise)
- [ ] Run ได้ทั้ง Kalman และ particle filter บน real data

---

### Phase 1.8: Markov Chains & Transfer Operators
**⏱ 1 สัปดาห์ | 8-12 ชม.**

**สิ่งที่ต้องรู้:**
- Discrete-time Markov chains
- Transition matrix
- Eigenvalues of transition matrix (λ₁ = 1 always, λ₂ = mixing rate)
- Stationary distribution
- Mixing time

**ทำไมต้องรู้สำหรับ paper:**
- **§11 Transfer Operator:** 30-bin Markov transition matrix of τ → λ₂(T) ≈ α₁
- Gap < 0.03 across sessions — transfer operator eigenvalue ≈ AR(1) coefficient
- Links microscopic dynamics (individual ticks) to macroscopic property (α₁)

**📖 Resources:**
1. **"Introduction to Probability" — Blitzstein & Hwang** — Ch 11: Markov Chains
2. **MIT OCW 18.600** — Lecture notes on Markov Chains (ฟรี)
3. **NumPy/SciPy** — `numpy.linalg.eig` สำหรับ eigenvalue computation

**💻 Exercises:**
- [ ] Build 30-bin transition matrix from real τ data (bin by quantile)
- [ ] Compute eigenvalues → verify λ₂ ≈ α₁ ≈ 0.395
- [ ] Verify gap |λ₂ - α₁| < 0.03 across sessions
- [ ] Compute stationary distribution → compare กับ empirical histogram of τ

**✅ Checkpoint:**
- [ ] อธิบายได้ว่า λ₂ ≈ α₁ หมายความว่า AR(1) coefficient captures the dominant mixing rate
- [ ] Build transition matrix + compute eigenvalues ได้จาก data

---

## Track 2: ML & Data Science
**ทำไม:** ต้อง implement models ใน 5 projects — จาก logistic regression ถึง Neural SDE

---

### Phase 2.1: Python Data Stack
**⏱ 2 สัปดาห์ | 15-20 ชม.**

**สิ่งที่ต้องรู้:**
- NumPy: vectorized operations, broadcasting, random
- Pandas: DataFrame, groupby, rolling, resample
- Polars: lazy evaluation, expressions, streaming (faster than Pandas)
- Matplotlib/Seaborn: publication-quality plots
- PyArrow: Parquet I/O

**⚠️ คุณอาจรู้อยู่แล้ว** — ถ้าใช้ Python ใน infra อยู่ ข้าม concept ที่รู้แล้ว focus เฉพาะ:
- Polars (ถ้ายังไม่เคยใช้ — เร็วกว่า Pandas มากสำหรับ tick data)
- NumPy broadcasting (ใช้ตลอดใน feature computation)
- Matplotlib customization (ต้องทำ publication plots)

**📖 Resources:**
1. **Polars User Guide** — https://docs.pola.rs/
2. **"Python for Data Analysis" — Wes McKinney** (3rd ed) — Pandas bible
3. **NumPy documentation** — broadcasting section specifically
4. **"Effective Pandas" — Matt Harrison** — short, practical patterns

**💻 Exercises:**
- [ ] Load tick Parquet file ด้วย Polars → compute basic stats (mean τ, σᵣ)
- [ ] Reimplement rolling AR(1) ด้วย Polars expressions (not loops)
- [ ] Benchmark Pandas vs Polars บน 1M tick feature computation
- [ ] Create publication-quality plot: α₁(t) time series กับ regime shading

**✅ Checkpoint:**
- [ ] Process 1M+ ticks โดยไม่ out-of-memory
- [ ] Feature computation ใช้ vectorized operations ไม่ใช่ Python loops
- [ ] สร้าง plot ที่พร้อมใส่ blog post ได้

---

### Phase 2.2: Classical ML Fundamentals
**⏱ 3-4 สัปดาห์ | 25-35 ชม.**

**สิ่งที่ต้องรู้:**
- Supervised learning: classification vs regression
- Logistic regression (from scratch → then sklearn)
- Decision trees, Random Forest
- Gradient boosting: XGBoost, LightGBM
- Regularization: L1, L2, early stopping
- Cross-validation (standard + walk-forward)
- Feature importance (SHAP, permutation importance)
- Metrics: accuracy, precision, recall, F1, ROC-AUC, PR-AUC
- Hyperparameter tuning: Optuna

**ทำไมต้องรู้สำหรับ paper/projects:**
- Project 1: Regime Classifier — Logistic → RF → XGBoost → compare
- Project 4: Crash Detection — imbalanced classification
- ทุก project ต้อง baseline comparison

**📖 Resources:**
1. **"Hands-on Machine Learning" — Aurélien Géron** (3rd ed)
   - Ch 1-4: Fundamentals (must-read)
   - Ch 5: SVMs (optional)
   - Ch 6-7: Trees + Ensembles
2. **fast.ai "Introduction to Machine Learning"** (older course, still excellent for fundamentals)
3. **XGBoost documentation** — https://xgboost.readthedocs.io/
4. **SHAP documentation** — https://shap.readthedocs.io/

**💻 Exercises:**
- [ ] Implement logistic regression from scratch (gradient descent)
- [ ] Build regime classifier: features → β₁ sign → logistic regression → accuracy
- [ ] Same task with XGBoost → compare → SHAP feature importance
- [ ] Implement walk-forward validation (ห้าม random split — paper rule §Universal Rules)
- [ ] Build crash detector with Isolation Forest → compute Precision@K (not accuracy!)
- [ ] Hyperparameter tuning กับ Optuna → show improvement curve

**✅ Checkpoint:**
- [ ] อธิบายได้ว่าทำไม random split ผิดสำหรับ time-series (future information leaks)
- [ ] อธิบาย SHAP value ของ SC₁₀₀ ใน regime classifier ได้
- [ ] อธิบายได้ว่าทำไม accuracy ผิดสำหรับ crash detection (base rate problem)
- [ ] Implement walk-forward CV ได้ ไม่ใช้ library

---

### Phase 2.3: Deep Learning for Time Series
**⏱ 3-4 สัปดาห์ | 30-40 ชม.**

**สิ่งที่ต้องรู้:**
- PyTorch fundamentals: tensors, autograd, DataLoader, training loop
- RNN, LSTM, GRU — sequence modeling
- 1D CNNs for time series
- Temporal Fusion Transformer (TFT) — attention for time series
- N-BEATS — pure DL for forecasting
- ROCKET / InceptionTime — time series classification
- Autoencoders — anomaly detection
- Training: batch norm, dropout, learning rate scheduling, early stopping
- torchsde — Neural SDEs (stretch goal for Project 3)

**ทำไมต้องรู้สำหรับ paper/projects:**
- Project 2: LSTM/GRU for volatility, TFT/N-BEATS (stretch)
- Project 3: Neural SDE ที่ learn θ, μ, σ จาก data
- Project 4: Autoencoder/ROCKET for crash detection

**📖 Resources:**
1. **fast.ai Practical Deep Learning** (ฟรี) — https://course.fast.ai/
   - Lessons 1-4: Fundamentals + training loop
   - Lesson 9: Time series
2. **"Hands-on ML" — Géron** Ch 15-16: RNNs, Attention
3. **PyTorch tutorials** — https://pytorch.org/tutorials/
4. **"Temporal Fusion Transformers" — Lim et al. (2021)** — original paper
5. **torchsde docs** — https://github.com/google-research/torchsde
6. **"Neural SDEs as Infinite-Dimensional GANs" — Kidger et al. (2021)** — Neural SDE primer

**💻 Exercises:**
- [ ] Build PyTorch training loop from scratch: DataLoader → model → loss → optimizer
- [ ] LSTM volatility forecaster: input = [σᵣ, AC(|η|), α₁] window → predict σ(n+k)
- [ ] Compare LSTM vs GRU vs simple feedforward on volatility → benchmark table
- [ ] Implement autoencoder for tick data → detect anomalous sessions
- [ ] (Stretch) Neural SDE: learn OU parameters from synthetic data → verify recovery of θ, μ, σ
- [ ] (Stretch) Neural SDE on real α(t) → compare กับ Kalman filter from Phase 1.7

**✅ Checkpoint:**
- [ ] Train LSTM ที่ beats GARCH baseline on volatility forecasting
- [ ] อธิบาย vanishing gradient problem ได้ และทำไม LSTM/GRU แก้ได้
- [ ] อธิบาย attention mechanism ใน TFT ได้ (คร่าวๆ)
- [ ] (Stretch) Run Neural SDE training loop ได้

---

### Phase 2.4: Finance-Specific ML
**⏱ 2-3 สัปดาห์ | 20-25 ชม.**

**สิ่งที่ต้องรู้:**
- Walk-forward validation (expanding window, sliding window)
- Purged cross-validation (gap between train/test to prevent leakage)
- Combinatorial purged CV (CPCV)
- Meta-labeling
- Feature importance: MDA (mean decrease accuracy)
- Backtesting: pitfalls and best practices
- Triple barrier method (labeling trades)

**ทำไมต้องรู้:**
- López de Prado's methods = gold standard ใน quant ML
- Interview question ที่ quant firm จะถาม: "how do you validate?"
- Roadmap universal rule: "Walk-forward validation เท่านั้น — ห้าม random split"

**📖 Resources:**
1. **"Advances in Financial Machine Learning" — Marcos López de Prado** ⭐
   - Ch 2: Financial Data Structures
   - Ch 3: Labeling (triple barrier)
   - Ch 7: Cross-Validation in Finance (MUST-READ)
   - Ch 8: Feature Importance
   - Ch 14: Backtest Statistics
2. **"Machine Learning for Asset Managers" — López de Prado**
   - Shorter, focused on portfolio applications
3. **López de Prado: "The 7 Reasons Most ML Funds Fail" (2018)** — ฟรี paper

**💻 Exercises:**
- [ ] Implement purged walk-forward CV from scratch
- [ ] Compare: random CV vs walk-forward CV vs purged CV on regime classifier → show information leakage
- [ ] Implement triple barrier labeling on tick data
- [ ] MDA feature importance: which features really matter สำหรับ regime classification?
- [ ] Backtest regime strategy กับ transaction costs (0.055% Bybit) → is there edge after fees?

**✅ Checkpoint:**
- [ ] อธิบาย 3 types of CV leakage ใน time series ได้ (temporal, overlap, lookahead)
- [ ] อธิบาย López de Prado's purged CV ได้ — ทำไม gap ระหว่าง train/test
- [ ] Backtest ที่ include realistic transaction costs ได้
- [ ] อธิบาย "7 Reasons Most ML Funds Fail" ได้

---

## Track 3: Finance Domain
**ทำไม:** ต้องเข้าใจว่า model อะไร ทำนายอะไร ใช้ตรงไหน ไม่ใช่แค่ run code

---

### Phase 3.1: Market Microstructure
**⏱ 2-3 สัปดาห์ | 15-25 ชม.**

**สิ่งที่ต้องรู้:**
- Order book: bid, ask, spread, depth
- Market orders vs limit orders
- Tick data: trade tick, quote tick
- Tick-level vs bar-level (M1, M5, etc.) — paper uses ticks, not bars
- Price formation: how trades become prices
- Bybit specifics: maker/taker fees (0.055%), XAUUSD contract specs
- Market makers vs informed traders
- Kyle's lambda (price impact)

**ทำไมต้องรู้สำหรับ paper:**
- Paper ทำงานระดับ tick — ต้องเข้าใจว่า tick คืออะไร
- §14 Field Classification: Type I vs Type II ขึ้นกับ tick rate (N)
- §7 Price equation: β₁ determined by sign-change rule (sell side vs buy side)
- §13 Crash: 28K ticks/sec — ต้องเข้าใจว่ามากแค่ไหน
- Transaction costs (0.055%) กิน edge — ต้องเข้าใจ fee structure

**📖 Resources:**
1. **"Trading and Exchanges" — Larry Harris**
   - Ch 1-6: Market structure fundamentals
   - THE definitive book on microstructure
2. **"Market Microstructure in Practice" — Lehalle & Laruelle** (2nd ed)
   - More modern, covers HFT
3. **Bybit API documentation** — https://bybit-exchange.github.io/docs/
4. **Bybit fee structure** — understand maker/taker model

**💻 Exercises:**
- [ ] Connect to Bybit WebSocket → observe raw tick stream → understand fields
- [ ] Build simple orderbook from limit order messages → visualize depth
- [ ] Compute bid-ask spread over time → correlate กับ volatility
- [ ] Count ticks per second across sessions → classify into paper's categories (volatile, tight, trending)
- [ ] Compute transaction cost impact: simulate 100 trades/month × 0.055% × 2 (round trip)

**✅ Checkpoint:**
- [ ] อธิบายได้ว่า tick trade message มีข้อมูลอะไร (timestamp, price, quantity, side)
- [ ] อธิบายได้ว่า paper ใช้ tick-level data ไม่ใช่ bars และข้อดีคืออะไร
- [ ] อธิบาย fee impact ได้: ทำไม $500 account ไม่คุ้มเทรด (จาก README)

---

### Phase 3.2: Volatility & Risk Metrics
**⏱ 2-3 สัปดาห์ | 15-25 ชม.**

**สิ่งที่ต้องรู้:**
- Realized volatility vs implied volatility
- Log returns: r = ln(P(t)/P(t-1))
- Rolling volatility (σᵣ)
- Sharpe ratio: (return - rf) / σ
- Sortino ratio: (return - rf) / downside σ
- Calmar ratio: return / max drawdown
- Maximum drawdown
- Value at Risk (VaR)
- Kelly criterion: optimal bet size = edge / odds

**ทำไมต้องรู้สำหรับ paper:**
- σᵣ ใช้ทั้ง paper: r(α₁, σᵣ) = -0.94
- |r|/σᵣ = Eq. 1 driver term
- Project 2 ทั้งหมด = volatility forecasting
- Project 5: Sharpe, Sortino, Calmar, max drawdown tracking
- Position sizing ด้วย Kelly criterion (regime-aware)

**📖 Resources:**
1. **"Quantitative Risk Management" — McNeil, Frey, Embrechts** — Ch 2: Risk metrics
2. **"Active Portfolio Management" — Grinold & Kahn** — Ch 5-6: Sharpe, information ratio
3. **QuantLib** (optional) — https://www.quantlib.org/
4. **empyrical** (Python library) — risk metric calculations

**💻 Exercises:**
- [ ] Compute log returns จาก tick prices → plot distribution → observe fat tails
- [ ] Compute rolling σᵣ (window=1000 ticks) → correlate กับ α₁ → verify r ≈ -0.94
- [ ] Implement Sharpe, Sortino, Calmar from scratch
- [ ] Implement max drawdown from equity curve
- [ ] Kelly criterion: given regime classifier accuracy, compute optimal position size
- [ ] Simulate 100 trades กับ realistic costs → compute net Sharpe

**✅ Checkpoint:**
- [ ] อธิบายได้ว่า Sharpe 0.5 vs 1.0 vs 2.0 หมายความว่าอะไรในทางปฏิบัติ
- [ ] อธิบาย Kelly criterion ได้ และทำไมต้อง reduce bet size เมื่อ uncertain
- [ ] อธิบาย r(α₁, σᵣ) = -0.94 ได้: เมื่อ volatility สูง → α₁ ลด → memory สั้นลง → market "forgets" เร็วขึ้น

---

### Phase 3.3: Backtesting & Strategy Evaluation
**⏱ 2 สัปดาห์ | 15-20 ชม.**

**สิ่งที่ต้องรู้:**
- Walk-forward backtesting (NOT in-sample optimization)
- Transaction cost modeling: fee + spread + slippage + market impact
- Survivorship bias
- Look-ahead bias
- Overfitting to backtest: Deflated Sharpe Ratio
- Statistical significance: how many trades do you need? (~100+ minimum)
- Paper trading vs live: slippage differences

**ทำไมต้องรู้สำหรับ paper:**
- Project 5: Paper trading bot ต้อง backtest ถูกวิธี
- Roadmap universal rules: include transaction costs, walk-forward only
- Paper caveat: crash edge "not practically exploitable" = honest backtesting

**📖 Resources:**
1. **"Advances in Financial ML" — López de Prado** — Ch 14: Backtest Statistics
2. **"Evidence-Based Technical Analysis" — David Aronson** — Ch 6: Backtesting pitfalls
3. **Bailey & López de Prado: "The Deflated Sharpe Ratio" (2014)** — ฟรี paper

**💻 Exercises:**
- [ ] Implement walk-forward backtest engine: train on expanding window → predict → trade → measure
- [ ] Compare backtest results: with vs without transaction costs → see how much edge disappears
- [ ] Compute Deflated Sharpe Ratio → understand multiple testing adjustment
- [ ] Deliberately overfit ด้วย 50 hyperparameters → show in-sample vs out-of-sample gap
- [ ] Backtest regime strategy on Bybit testnet data → report realistic metrics

**✅ Checkpoint:**
- [ ] อธิบาย 5 common backtesting pitfalls ได้ (จาก Roadmap "Common Pitfalls")
- [ ] อธิบาย Deflated Sharpe Ratio ได้
- [ ] Run backtest ที่ include realistic costs แล้ว report honest results

---

### Phase 3.4: Sign-Change Analysis & Regime Theory
**⏱ 1-2 สัปดาห์ | 10-15 ชม.**

**สิ่งที่ต้องรู้:**
- Sign-change rate: S = F(SC₁₀₀) where SC = fraction of sign changes in window
- SC₁₀₀ as regime order parameter
- β₁: regression slope of returns on past returns (momentum vs mean-reversion)
- r(SC₁₀₀, β₁) = -0.95: low SC = trending, high SC = reverting
- Four-level hierarchy: microstructure → timing field → regime → price (§16)

**ทำไมต้องรู้:**
- §9 is the bridge between microstructure and tradeable regimes
- SC₁₀₀ is the most important single feature in the entire paper
- The -0.95 correlation means SC₁₀₀ alone almost determines regime

**📖 Resources:**
1. **Paper v6 §9, §16** — primary source
2. **Implement from paper equations directly** — best way to learn

**💻 Exercises:**
- [ ] Compute SC₁₀₀ from tick data (count sign changes in last 100 ticks / 100)
- [ ] Compute β₁ (regression slope) → plot SC₁₀₀ vs β₁ → verify r = -0.95
- [ ] Label regimes: low SC (< 0.40) = trending, high SC (> 0.50) = reverting
- [ ] Build the four-level hierarchy diagram from real data → verify each level's predictive power
- [ ] RSI+SMA strategy ใน low-SC regime → verify 72% hit rate for magnitude

**✅ Checkpoint:**
- [ ] อธิบาย four-level hierarchy ได้ทั้งหมด
- [ ] อธิบายได้ว่า SC₁₀₀ = 0.3 vs 0.5 หมายความว่าอะไรสำหรับ strategy selection
- [ ] อธิบายได้ว่า RSI+SMA 72% ทำนาย magnitude ไม่ใช่ direction — และ implication คืออะไร

---

## Track 4: Paper v6 Deep Dive
**ทำไม:** นี่คือ integration layer — เชื่อม math + ML + finance เข้ากับทุกสมการใน paper

---

### How to Use Track 4

ทุก paper section ข้างล่าง list prerequisites จาก Track 1-3 ดังนั้น:
1. เช็คว่าผ่าน checkpoint ของ prerequisites แล้ว
2. อ่าน paper section นั้น
3. ทำ exercises ที่ reproduce paper results
4. เขียน explanation ด้วยคำของตัวเอง (สำหรับ blog / interview prep)

---

### §3 Timing Equation (Eq. 1)
**Prerequisites:** Phase 1.2 (AR models), Phase 3.1 (tick data)

**Equation:** τ(n+1) = α₁τ(n) + α₂τ(n-1) + β·|r(n)|/σᵣ + c + ε(n)

**Reproduce:**
- [ ] Fit AR(2) + exogenous |r|/σᵣ on each of 7 sessions
- [ ] Verify Table 2 values: α₁ ∈ [0.360, 0.441], α₂ ∈ [0.054, 0.169]
- [ ] Verify R² ∈ [0.159, 0.265]
- [ ] Verify |AC(ε)| < 0.02 (residuals are clean)
- [ ] Verify α₁ = 0.395 ± 0.027 (CV 7%) — universal across sessions

**Write-up prompt:** "อธิบายว่า timing equation จับ 3 สิ่ง: memory (α₁), oscillation (α₂), volatility coupling (β)"

---

### §4 Physical Origin of α₁
**Prerequisites:** Phase 1.2 (regression), Phase 3.2 (volatility)

**Key result:** r(α₁, σᵣ) = -0.94

**Reproduce:**
- [ ] Compute rolling α₁ and σᵣ across sessions
- [ ] Scatter plot α₁ vs σᵣ → verify strong negative correlation
- [ ] Verify Theorem 2-3: α₁ ↑ when volatility ↓, α₁ decreasing/increasing conditions

**Write-up prompt:** "เมื่อ volatility สูงขึ้น market 'forgets' เร็วขึ้น (α₁ ลด) — อธิบาย physical intuition"

---

### §5 Three Memory Components
**Prerequisites:** Phase 1.2 (AR), Phase 1.4 (Hurst), Phase 1.8 (Markov)

**Key result:** τ has 3 memory components: AR + oscillation (Δr) + fractional (H ≈ 0.15)

**Reproduce:**
- [ ] Compute Eq. 5 three memory components
- [ ] Verify H ≈ 0.15 for fractional component
- [ ] Show that AR(2) alone doesn't capture all memory → residuals still correlated at long lags

**Write-up prompt:** "ทำไม AR(2) ไม่พอ: long-memory component ที่ Markov model จับไม่ได้"

---

### §7 Price Equation (Eq. 3)
**Prerequisites:** Phase 1.2 (regression), Phase 3.4 (sign-change)

**Equation:** r(n+1) = β₁r(n) + η(n+1) where β₁ = f(SC₁₀₀), R² = 0.003–0.22

**Reproduce:**
- [ ] Reproduce Table 4: per-session β₁ and R²
- [ ] Verify β₁ < 0 in reverting sessions, β₁ > 0 in trending
- [ ] Show R² rises during crash (Session F: ~16%)

**Write-up prompt:** "R² = 0.003 ไม่ได้แปลว่าไร้ค่า — structural insight vs point prediction"

---

### §8 ARCH Structure (Eq. 4)
**Prerequisites:** Phase 1.3 (ARCH/GARCH)

**Equation:** σ²(n) = σ̄² + 0.15·η²(n-1) + 0.07·η²(n-2)

**Reproduce:**
- [ ] Fit ARCH(2) to price noise η → verify a ≈ 0.15, b ≈ 0.07
- [ ] Verify volatility clustering: AC(|η|,1) ≈ 0.27 (normal), ≈ 0.41 (crash)
- [ ] Power-law duration of 4 σ events ≥ 0.62 for exponential test

---

### §9 Regime Equation
**Prerequisites:** Phase 3.4 (sign-change analysis)

**Reproduce:**
- [ ] Verify r(SC₁₀₀, β₁) = -0.95
- [ ] Build regime classification from SC₁₀₀ alone → compare กับ ML approach

---

### §10 Coupling Asymmetry
**Prerequisites:** Phase 1.2 (regression)

**Key result:** |γ/β₁| ≈ 10⁻³ — direction is universal, magnitude is not

**Reproduce:**
- [ ] Compute γ from all sessions → verify near zero
- [ ] Confirm |γ/β₁| ratio across sessions

---

### §11 Transfer Operator
**Prerequisites:** Phase 1.8 (Markov chains)

**Reproduce:**
- [ ] Build 30-bin transition matrix → compute λ₂ → verify ≈ α₁

---

### §12 α(t) Dynamics (Eq. 6)
**Prerequisites:** Phase 1.5 (OU process), Phase 1.7 (Kalman filters)

**Equation:** dx = 0.472(0.347 - x)dt + 0.090 dW

**Reproduce:**
- [ ] Fit OU to real α(t) → verify θ, μ, σ values
- [ ] Verify half-life ≈ 3 hours
- [ ] Verify R² = 0.279 for AR(1) representation
- [ ] Verify σ "does not drive α₁" — noise is small relative to mean-reversion

---

### §13 Crash Dynamics
**Prerequisites:** Phase 1.3 (ARCH), Phase 3.2 (risk metrics)

**Reproduce:**
- [ ] Analyze Session F (Jan 30): 1.95M crash ticks, 28K/sec
- [ ] Verify β₁ ≈ +0.40 (instantaneous momentum)
- [ ] Verify kurtosis 9.81, AC(|r|) = 0.41
- [ ] Show crash edge is diluted on M1 bars (Remark 3)

---

### §14 Field Classification
**Prerequisites:** Phase 1.8 (Markov), Phase 3.1 (tick data)

**Reproduce:**
- [ ] Classify sessions: Type I (N < 300K, k ≈ 5-10) vs Type II (N > 700K)
- [ ] Verify: concatenating 4 single-day Type I sessions (420K ticks) remains Type I
- [ ] Verify: gap-cleaning doesn't change Type II to Type I for τ > 2

---

### §15 Total Memory Conservation
**Prerequisites:** Phase 1.2 (AR), Phase 1.4 (Hurst)

**Key result:** α₁ + α₂ = 0.475, CV 9.5%

**Reproduce:**
- [ ] Verify conservation across all sessions
- [ ] Show α₁ and α₂ anti-correlate: r(α₁, α₂) ≈ -0.60
- [ ] Verify Remark 1: empirical gap between Markov and fractal components

---

### §15.2 Cross-Market (BTC)
**Prerequisites:** All above completed for XAUUSD

**Reproduce:**
- [ ] Run full pipeline on BTCUSDT data
- [ ] Verify same equations hold: σ₂/σ₁ = 0.56 (vs 0.24 for XAU)
- [ ] Verify Field Type II appears on 2 sessions

---

### §18 Strategy-Regime Interaction
**Prerequisites:** Phase 3.3 (backtesting), Phase 3.4 (sign-change)

**Reproduce:**
- [ ] RSI+SMA ใน low-SC regime → verify 72% hit rate
- [ ] Confirm: magnitude prediction, NOT direction
- [ ] Include transaction costs → assess practical edge

---

## Recommended Weekly Schedule

สำหรับ 15-20 ชม./สัปดาห์:

| Day | Hours | Focus |
|-----|-------|-------|
| Mon | 3 | Track 1 (Math) — read + work through problems |
| Tue | 3 | Track 2 (ML) — implement + run experiments |
| Wed | 3 | Track 3 (Finance) — read + domain exercises |
| Thu | 3 | Track 4 (Paper) — reproduce results |
| Fri | 2 | Review week's work, write notes, update progress |
| Sat | 3 | Deep work — finish exercises, debug, catch up |
| Sun | — | Rest (burnout prevention) |

---

## Progress Tracker

### Track 1: Math & Statistics
- [ ] Phase 1.1: Probability & Statistics (~3 wks)
- [ ] Phase 1.2: Linear Regression & Autocorrelation (~3 wks)
- [ ] Phase 1.3: ARCH/GARCH & Volatility Modeling (~3 wks)
- [ ] Phase 1.4: Hurst Exponent & Long Memory (~2 wks)
- [ ] Phase 1.5: Stochastic Calculus & OU Process (~4 wks)
- [ ] Phase 1.6: Hawkes Processes (~2 wks)
- [ ] Phase 1.7: Kalman & Particle Filters (~3 wks)
- [ ] Phase 1.8: Markov Chains & Transfer Operators (~1 wk)

### Track 2: ML & Data Science
- [ ] Phase 2.1: Python Data Stack (~2 wks)
- [ ] Phase 2.2: Classical ML Fundamentals (~4 wks)
- [ ] Phase 2.3: Deep Learning for Time Series (~4 wks)
- [ ] Phase 2.4: Finance-Specific ML (~3 wks)

### Track 3: Finance Domain
- [ ] Phase 3.1: Market Microstructure (~3 wks)
- [ ] Phase 3.2: Volatility & Risk Metrics (~3 wks)
- [ ] Phase 3.3: Backtesting & Strategy Evaluation (~2 wks)
- [ ] Phase 3.4: Sign-Change Analysis & Regime Theory (~2 wks)

### Track 4: Paper v6 Deep Dive
- [ ] §3 Timing Equation
- [ ] §4 Physical Origin of α₁
- [ ] §5 Three Memory Components
- [ ] §7 Price Equation
- [ ] §8 ARCH Structure
- [ ] §9 Regime Equation
- [ ] §10 Coupling Asymmetry
- [ ] §11 Transfer Operator
- [ ] §12 α(t) Dynamics
- [ ] §13 Crash Dynamics
- [ ] §14 Field Classification
- [ ] §15 Total Memory Conservation
- [ ] §15.2 Cross-Market (BTC)
- [ ] §18 Strategy-Regime Interaction

---

## What You Can Skip (Infra/DevOps Already Covered)

คุณแข็งอยู่แล้ว — ไม่ต้องเรียนใหม่ แค่ note เฉพาะ finance-specific:

| Topic | You Already Know | Finance-Specific Note |
|-------|------------------|----------------------|
| Docker | ✅ | Note: ML model images tend to be large (PyTorch ~2GB) — multi-stage builds essential |
| Kubernetes | ✅ | Note: GPU scheduling for training, CPU for inference serving |
| Kafka | ✅ | Note: partition by symbol, key by timestamp — tick ordering critical |
| CI/CD | ✅ | Note: ML CI includes model validation gates (accuracy threshold) |
| Monitoring | ✅ | Note: model drift detection = new metric type (data distribution shift) |
| Terraform/IaC | ✅ | Note: ML infra adds MLflow server, feature store, model registry |
| Networking | ✅ | Note: Bybit WebSocket latency matters — colocate if possible |
| Linux/shell | ✅ | — |

---

## Resource Summary (Priority Order)

### Must-Read Books
1. **"Advances in Financial Machine Learning"** — López de Prado (Ch 2, 7, 8, 14)
2. **"Hands-on Machine Learning"** — Géron (Ch 1-7, 15-16)
3. **"Applied Stochastic Differential Equations"** — Särkkä & Solin (Ch 1-4, 6)
4. **"Kalman and Bayesian Filters in Python"** — Labbe (Ch 1-8, 12)
5. **"Think Stats"** — Downey (Ch 1-9)

### Must-Read Papers
1. **Your paper v6** — every equation, every table
2. **López de Prado: "The 7 Reasons Most ML Funds Fail"** (2018)
3. **Gu, Kelly, Xiu: "Empirical Asset Pricing via ML"** (2020)
4. **Bacry et al: "Hawkes processes in finance"** (2015)
5. **Lim et al: "Temporal Fusion Transformers"** (2021)

### Free Online Courses
1. **fast.ai Practical Deep Learning** — https://course.fast.ai/
2. **Hyndman "Forecasting: Principles and Practice"** — https://otexts.com/fpp3/
3. **Khan Academy Statistics** — for filling gaps

### Key Python Libraries
| Library | Purpose | Phase |
|---------|---------|-------|
| polars | Fast DataFrames | 2.1 |
| scikit-learn | Classical ML | 2.2 |
| xgboost / lightgbm | Gradient boosting | 2.2 |
| pytorch | Deep learning | 2.3 |
| arch | ARCH/GARCH models | 1.3 |
| pykalman | Kalman filter | 1.7 |
| particles | Particle filter | 1.7 |
| torchsde | Neural SDEs | 2.3 |
| nolds | Hurst exponent | 1.4 |
| tick / hawkeslib | Hawkes processes | 1.6 |
| optuna | Hyperparameter tuning | 2.2 |
| shap | Feature importance | 2.2 |
| mlflow | Experiment tracking | (infra, you know this) |
| streamlit | Demos | (infra, you know this) |

---

**Remember:** เป้าหมายไม่ใช่เรียนทุกอย่างก่อนลงมือ — เรียน 4 tracks คู่ขนานกับ building projects
Phase 1.1-1.2 + 2.1-2.2 + 3.1 พอ → เริ่ม Project 1 ได้เลย
ไม่ต้องรอจบ Track 1 ทั้งหมดก่อน

Ship > perfect. Build while learning. 🚀
