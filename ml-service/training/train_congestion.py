import json
import numpy as np
import pandas as pd
from pathlib import Path
from xgboost import XGBRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

H = 6                                               # predict 6 readings ahead = 30 minutes
df = pd.read_csv("data/processed/synthetic_traffic.csv", parse_dates=["time"])

df["slot"] = df["time"].dt.hour * 12 + df["time"].dt.minute // 5
df["dow"] = df["time"].dt.dayofweek
for k in (1, 2, 3, 6):
    df[f"lag{k}"] = df["count"].shift(k)
df["mean6"] = df["count"].rolling(6).mean()
df["hour_sin"] = np.sin(2 * np.pi * df["slot"] / 288)
df["hour_cos"] = np.cos(2 * np.pi * df["slot"] / 288)
df["rain_next"] = df["rain"].rolling(H).mean().shift(-H)    # weather forecast for the next 30 min
df["event_next"] = df["event"].rolling(H).max().shift(-H)   # control-room events due in the next 30 min
df["target"] = df["count"].shift(-H)
df["target_time"] = df["time"] + pd.Timedelta(minutes=5 * H)

FEATURES = ["count", "lag1", "lag2", "lag3", "lag6", "mean6", "hour_sin", "hour_cos", "dow",
            "rain", "rain_next", "event", "event_next", "accident"]
df = df.dropna().reset_index(drop=True)

cut = int(len(df) * 0.8)                            # train on the first 80 percent, test on the last 20
train, test = df.iloc[:cut], df.iloc[cut:]

model = XGBRegressor(n_estimators=400, max_depth=6, learning_rate=0.05,
                     subsample=0.8, colsample_bytree=0.8, random_state=42)
model.fit(train[FEATURES], train["target"])
pred = np.clip(model.predict(test[FEATURES]), 0, None)

# Baseline 1: the count stays what it is now
persist = test["count"].to_numpy()
# Baseline 2: the usual count for that weekday and time of day
hist = train.groupby(["dow", "slot"])["count"].mean().to_dict()
tt = test["target_time"]
hist_pred = np.array([hist.get((d, s), train["count"].mean())
                      for d, s in zip(tt.dt.dayofweek, tt.dt.hour * 12 + tt.dt.minute // 5)])

def scores(y, p):
    return {"MAE": round(float(mean_absolute_error(y, p)), 2),
            "RMSE": round(float(np.sqrt(mean_squared_error(y, p))), 2)}

y = test["target"].to_numpy()
results = {"XGBoost": scores(y, pred),
           "Same as now": scores(y, persist),
           "Usual for that time": scores(y, hist_pred)}
for name, sc in results.items():
    print(f"{name:20s} MAE {sc['MAE']:6.2f}   RMSE {sc['RMSE']:6.2f}")

print("\nMost useful features:")
imp = sorted(zip(FEATURES, model.feature_importances_), key=lambda t: -t[1])
for f, v in imp[:6]:
    print(f"  {f:10s} {v:.3f}")

Path("ml-service/models").mkdir(parents=True, exist_ok=True)
Path("ml-service/training/reports").mkdir(parents=True, exist_ok=True)
model.save_model("ml-service/models/congestion_xgb.json")
json.dump(results, open("ml-service/training/reports/metrics_congestion.json", "w"), indent=2)

last = test.iloc[-3 * 288:]                         # plot the last 3 days of the test period
plt.figure(figsize=(12, 4))
plt.plot(last["target_time"], last["target"], label="Actual", linewidth=1)
plt.plot(last["target_time"], pred[-len(last):], label="XGBoost forecast", linewidth=1)
plt.ylabel("Vehicles in view")
plt.title("30-minute-ahead traffic forecast (simulated data, test period)")
plt.legend()
plt.tight_layout()
plt.savefig("ml-service/training/reports/congestion_test.png", dpi=150)
print("\nsaved model, metrics and plot in ml-service")