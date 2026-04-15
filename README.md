# Smart Mobility AI — SafeRoute Intelligence

An AI-powered route safety prediction system with **Google Maps integration**, providing real-time route visualization, turn-by-turn directions, and ML-based safety analysis.

## 🚀 Features

### Core Features
- **AI-Powered Safety Analysis** — Random Forest ML model predicts route safety using traffic, crime, lighting, and accident data
- **Google Maps Integration** — Interactive map with real-time route visualization
- **Turn-by-Turn Directions** — Step-by-step navigation instructions from Google Directions API
- **Google Places Autocomplete** — Smart location suggestions as you type
- **Multiple Route Modes** — Choose between Safest, Balanced, or Fastest routes

### Navigation Features
- **Travel Mode Selection** — Switch between Driving, Transit, Walking, and Bicycling
- **Traffic Layer Toggle** — View real-time traffic conditions on the map
- **Fullscreen Map** — Expand the map for a better view
- **Swap Locations** — Quick button to reverse source and destination
- **Geolocation** — "Locate Me" button uses GPS to detect your current position

### Safety Features
- **Emergency SOS Button** — Quick access to emergency services (112, Police, Ambulance, Fire)
- **Find Nearest Hospital** — Uses Google Places API to locate hospitals near you and navigate there
- **Live Safety Alerts** — Real-time alerts for accidents, construction, weather, and road closures
- **Risk Breakdown** — Visual breakdown of Safe/Medium/Risky scores per route

### UI/UX Features
- **Dark/Light Theme** — Toggle between dark and light modes with matching map styles
- **Responsive Design** — Works on desktop, tablet, and mobile
- **Glassmorphism Design** — Modern glass-effect UI with smooth animations
- **Animated Particles** — Subtle background particle effects

## 🛠️ Setup

### 1. Install Dependencies
```bash
pip install -r requirements.txt
```

### 2. Set Google Maps API Key
Get a key from [Google Cloud Console](https://console.cloud.google.com/) with these APIs enabled:
- Maps JavaScript API
- Directions API
- Places API
- Geocoding API

Set your key in `app.py`:
```python
GOOGLE_MAPS_API_KEY = 'YOUR_API_KEY_HERE'
```

Or use an environment variable:
```bash
set GOOGLE_MAPS_API_KEY=your_key_here
```

### 3. Train the ML Model
```bash
python train_model.py
```

### 4. Run the Server
```bash
python app.py
```

Visit **http://127.0.0.1:5000** in your browser.

## 📁 Project Structure
```
techflix/
├── app.py                    # Flask backend
├── train_model.py            # ML model training script
├── model.pkl                 # Trained model (generated)
├── requirements.txt          # Python dependencies
├── data/
│   ├── routes.json           # Route data for prediction
│   └── training_data.csv     # Training dataset
├── utils/
│   ├── __init__.py
│   └── predict.py            # ML prediction utility
├── templates/
│   └── index.html            # Main HTML template
└── static/
    ├── css/
    │   └── style.css         # Complete design system
    └── js/
        └── script.js         # Frontend logic + Google Maps
```

## 🧠 How It Works

1. **User enters** source and destination locations
2. **Google Maps** calculates the actual route with directions
3. **ML Model** analyzes predefined routes for safety prediction
4. **Results** are displayed with the interactive map, directions, and AI safety ratings
5. **Emergency features** provide quick access to help when needed

## 📋 Tech Stack
- **Backend**: Flask (Python)
- **ML**: scikit-learn (Random Forest Classifier)
- **Frontend**: HTML5, CSS3, JavaScript
- **Maps**: Google Maps JavaScript API
- **Design**: Custom glassmorphism design system with Inter font
