from flask import Flask, render_template, request, jsonify
import json
import os
from utils.predict import predict_route

app = Flask(__name__)

# Load routes
with open('data/routes.json') as f:
    routes = json.load(f)

# Google Maps API key — set via environment variable or hardcode for development
GOOGLE_MAPS_API_KEY = os.environ.get('GOOGLE_MAPS_API_KEY', 'YOUR_API_KEY_HERE')

@app.route('/')
def home():
    return render_template('index.html', api_key=GOOGLE_MAPS_API_KEY)

@app.route('/get_routes', methods=['POST'])
def get_routes():
    data = request.get_json()
    source = data.get('source', '')
    destination = data.get('destination', '')
    mode = data.get('mode', 'safe')  # safe, fast, balanced

    results = []

    for route in routes:
        prediction = predict_route(route)
        results.append({
            "name": route["name"],
            "risk": prediction["label"],
            "confidence": prediction["confidence"],
            "scores": prediction["scores"],
            "details": {
                "traffic": route["traffic"],
                "crime": route["crime"],
                "lighting": "Good" if route["lighting"] == 1 else "Poor",
                "accidents": route["accidents"]
            }
        })

    # Sort routes based on mode
    if mode == 'safe':
        risk_order = {"Safe": 0, "Medium": 1, "Risky": 2}
        results.sort(key=lambda x: risk_order.get(x["risk"], 3))
    elif mode == 'fast':
        risk_order = {"Safe": 2, "Medium": 1, "Risky": 0}
        results.sort(key=lambda x: risk_order.get(x["risk"], 3))
    else:
        risk_order = {"Safe": 0, "Medium": 0, "Risky": 2}
        results.sort(key=lambda x: risk_order.get(x["risk"], 3))

    return jsonify({
        "source": source,
        "destination": destination,
        "mode": mode,
        "routes": results,
        "recommended": results[0]["name"] if results else None
    })

@app.route('/api/key')
def get_api_key():
    """Return obfuscated API key status"""
    return jsonify({
        "configured": GOOGLE_MAPS_API_KEY != 'YOUR_API_KEY_HERE',
    })

if __name__ == '__main__':
    app.run(debug=True)
