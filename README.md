# 🥗 NutriBot — AI Nutrition Agent

**An AI-powered Nutrition Agent web application built with Python Flask and IBM Watsonx.ai Granite models.**

---

## ✨ Features

| Feature | Description |
|---|---|
| 💬 **AI Chat** | Real-time nutrition Q&A powered by IBM Granite 3.3 |
| 📊 **Dashboard** | TDEE calculator, macro distribution pie chart, and daily tips |
| 🍽️ **Meal Planner** | AI-generated Indian & global daily meal plans |
| ⚖️ **BMI Calculator** | Asian/South Asian BMI thresholds with diet advice |
| 👨‍👩‍👧 **Family Planner** | Personalized nutrition for each family member |
| 🌙 **Dark Mode** | Toggle between light and dark themes |
| 📱 **Mobile Responsive** | Fully responsive Bootstrap 5 UI |
| 🇮🇳 **Indian Food Focus** | Specialized for Indian cuisine and dietary patterns |

---

## 🏗️ Project Structure

```
nutrition-agent/
├── app.py                  # Flask backend + Watsonx.ai integration
├── requirements.txt        # Python dependencies
├── .env.example            # Environment variables template
├── .gitignore
├── templates/
│   └── index.html          # Main frontend template
└── static/
    ├── css/
    │   └── style.css       # Custom CSS (dark mode, animations)
    └── js/
        └── app.js          # Frontend JavaScript
```

---

## 🚀 Quick Start

### 1. Clone / Download the Project

```bash
git clone <your-repo-url>
cd nutrition-agent
```

### 2. Create a Python Virtual Environment

```bash
# Windows
python -m venv venv
venv\Scripts\activate

# macOS / Linux
python3 -m venv venv
source venv/bin/activate
```

### 3. Install Dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure IBM Watsonx.ai

Copy the example env file and fill in your credentials:

```bash
cp .env.example .env
```

Edit `.env`:

```env
WATSONX_API_KEY=your_ibm_cloud_api_key_here
WATSONX_PROJECT_ID=your_watsonx_project_id_here
WATSONX_URL=https://us-south.ml.cloud.ibm.com
GRANITE_MODEL_ID=ibm/granite-3-3-8b-instruct
FLASK_SECRET_KEY=your-random-secret-key-here
```

#### How to get your IBM Cloud credentials:

1. **API Key** → [IBM Cloud IAM](https://cloud.ibm.com/iam/apikeys) → Create API key
2. **Project ID** → [IBM Watsonx.ai](https://dataplatform.cloud.ibm.com/) → Your Project → **Manage** tab → **General** → Copy Project ID
3. **URL** → Use `https://us-south.ml.cloud.ibm.com` for US South region (default)

### 5. Run the Application

```bash
python app.py
```

Open your browser at: **http://localhost:5000**

---

## ⚙️ Customizing the Agent (AGENT_INSTRUCTIONS)

The most powerful feature is the `AGENT_INSTRUCTIONS` block at the top of [`app.py`](app.py). You can customize:

```python
AGENT_INSTRUCTIONS = """
You are NutriBot...

TONE & PERSONALITY:
- ...change tone here

DIET SPECIALIZATIONS:
- ...add your specializations

SAFETY RULES:
- ...add your safety rules
"""
```

### Example customizations:

**Change to a strict keto specialist:**
```python
# In AGENT_INSTRUCTIONS, change DIET SPECIALIZATIONS:
DIET SPECIALIZATIONS:
- Ketogenic and low-carb diet expert
- Target <50g net carbs per day
- Emphasize healthy fats and moderate protein
```

**Add Ayurvedic nutrition:**
```python
DIET SPECIALIZATIONS:
- Ayurvedic nutrition principles (Vata, Pitta, Kapha doshas)
- Seasonal eating aligned with Ayurvedic calendar
```

**Change agent name and personality:**
```python
# Change the first line:
You are AyurBot, a calm and wise Ayurvedic nutrition guide...
```

---

## 🌐 Deployment

### Option A: Local (Development)

```bash
FLASK_DEBUG=true python app.py
```

### Option B: Gunicorn (Production Linux/Mac)

```bash
pip install gunicorn
gunicorn -w 4 -b 0.0.0.0:5000 app:app
```

### Option C: IBM Code Engine (Cloud)

```bash
# 1. Build and push Docker image
docker build -t nutribot .
docker push your-registry/nutribot

# 2. Deploy to IBM Code Engine
ibmcloud ce application create \
  --name nutribot \
  --image your-registry/nutribot \
  --port 5000 \
  --env WATSONX_API_KEY=... \
  --env WATSONX_PROJECT_ID=...
```

### Option D: Heroku

```bash
# Create Procfile
echo "web: gunicorn app:app" > Procfile

# Deploy
heroku create your-app-name
heroku config:set WATSONX_API_KEY=your_key
heroku config:set WATSONX_PROJECT_ID=your_project
git push heroku main
```

### Option E: Railway / Render

1. Connect your GitHub repository
2. Set environment variables in the dashboard:
   - `WATSONX_API_KEY`
   - `WATSONX_PROJECT_ID`
   - `FLASK_SECRET_KEY`
3. Set start command: `gunicorn app:app`

---

## 📋 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET`  | `/` | Main application |
| `POST` | `/api/chat` | Send chat message → AI response |
| `GET`  | `/api/profile` | Get user profile |
| `POST` | `/api/profile` | Save user profile |
| `POST` | `/api/bmi` | Calculate BMI |
| `POST` | `/api/meal-plan` | Generate daily meal plan |
| `POST` | `/api/family-plan` | Generate family nutrition plan |
| `POST` | `/api/clear-history` | Clear chat history |
| `GET`  | `/api/nutrition-tips` | Get nutrition tips list |

---

## 🔧 Configuration Options

| Variable | Default | Description |
|----------|---------|-------------|
| `WATSONX_API_KEY` | — | **Required.** IBM Cloud API key |
| `WATSONX_PROJECT_ID` | — | **Required.** Watsonx.ai Project ID |
| `WATSONX_URL` | `https://us-south.ml.cloud.ibm.com` | Regional endpoint |
| `GRANITE_MODEL_ID` | `ibm/granite-3-3-8b-instruct` | Granite model to use |
| `FLASK_SECRET_KEY` | random | Session encryption key |
| `FLASK_DEBUG` | `false` | Enable debug mode |
| `PORT` | `5000` | Application port |

---

## 🔒 Security Notes

- Never commit your `.env` file to version control
- `.gitignore` already excludes `.env`
- Rotate your `FLASK_SECRET_KEY` in production
- Use environment variables (not `.env`) in cloud deployments

---

## 🛠️ Troubleshooting

| Issue | Solution |
|-------|----------|
| `Authentication failed` | Check `WATSONX_API_KEY` in `.env` |
| `Project not found` | Verify `WATSONX_PROJECT_ID` |
| `Rate limit reached` | Wait 60 seconds and retry |
| `Module not found` | Run `pip install -r requirements.txt` |
| Chat says "not configured" | Both `WATSONX_API_KEY` and `WATSONX_PROJECT_ID` must be set |

---

## 📄 License

MIT License — free to use, modify, and distribute.

---

*Built with ❤️ using IBM Watsonx.ai + Flask*
