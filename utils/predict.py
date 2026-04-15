import pickle
import os

model_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'model.pkl')

with open(model_path, 'rb') as f:
    model = pickle.load(f)

def predict_route(route):
    features = [[
        route["traffic"],
        route["crime"],
        route["lighting"],
        route["accidents"]
    ]]

    prediction = model.predict(features)[0]
    probabilities = model.predict_proba(features)[0]

    if prediction == 0:
        risk_label = "Safe"
    elif prediction == 1:
        risk_label = "Medium"
    else:
        risk_label = "Risky"

    # Return confidence score as a percentage
    confidence = round(max(probabilities) * 100, 1)

    return {
        "label": risk_label,
        "confidence": confidence,
        "scores": {
            "safe": round(probabilities[0] * 100, 1),
            "medium": round(probabilities[1] * 100, 1),
            "risky": round(probabilities[2] * 100, 1)
        }
    }
