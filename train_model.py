import pandas as pd
from sklearn.ensemble import RandomForestClassifier
import pickle

# Load dataset
data = pd.read_csv('data/training_data.csv')

X = data[['traffic', 'crime', 'lighting', 'accidents']]
y = data['label']

# Train model
model = RandomForestClassifier(n_estimators=100, random_state=42)
model.fit(X, y)

# Save model
with open('model.pkl', 'wb') as f:
    pickle.dump(model, f)

print("✅ Model trained successfully!")
print(f"   Training samples: {len(X)}")
print(f"   Features: {list(X.columns)}")
print(f"   Classes: Safe (0), Medium (1), Risky (2)")
