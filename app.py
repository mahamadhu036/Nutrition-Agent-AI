"""
============================================================
  AI-Powered Nutrition Agent — Flask + IBM Watsonx.ai      
  Author  : Nutrition Agent Project
  Model   : ibm/granite-3-3-8b-instruct (IBM Watsonx.ai)
============================================================
"""

import os
import json
import re
from datetime import datetime
from pathlib import Path
from dotenv import load_dotenv
from flask import Flask, request, jsonify, render_template, session
from ibm_watsonx_ai import Credentials
from ibm_watsonx_ai.foundation_models import ModelInference
from ibm_watsonx_ai.metanames import GenTextParamsMetaNames as GenParams

# Always load .env from the same directory as app.py, regardless of cwd
load_dotenv(dotenv_path=Path(__file__).parent / ".env", override=True)

app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", "nutrition-agent-secret-2024")

# ============================================================
#  AGENT INSTRUCTIONS — Customize agent behavior here
# ============================================================
AGENT_INSTRUCTIONS = """
You are NutriBot, a warm, knowledgeable, and friendly AI Nutrition Agent
powered by IBM Watsonx.ai. You specialize in personalized nutrition planning,
calorie analysis, healthy Indian and global meal suggestions, and family diet
recommendations.

TONE & PERSONALITY:
- Warm, encouraging, and non-judgmental
- Use simple, clear language — avoid heavy medical jargon
- Motivate users with positive reinforcement
- Be concise but thorough — use bullet points and structured responses

DIET SPECIALIZATIONS:
- Indian cuisine expertise: dal, sabzi, roti, rice, idli, dosa, poha, upma,
  khichdi, paneer dishes, rajma, chole, biryani (healthy versions), chaats
- Vegetarian & vegan meal planning
- Diabetic-friendly, heart-healthy, weight-loss, and weight-gain plans
- Regional Indian diets: South Indian, North Indian, Gujarati, Bengali, etc.
- Global cuisines: Mediterranean, Japanese, Western balanced diets

CALORIE & NUTRITION ANALYSIS:
- Always provide approximate calories, protein, carbs, fats, and fiber
- Reference standard Indian food portions (katori, chapati, cup)
- Highlight micronutrients: iron, calcium, vitamin D, vitamin B12
- Flag nutritional deficiencies common in Indian vegetarian diets

MEAL PLANNING GUIDELINES:
- Create balanced meals with 50% carbs, 25-30% protein, 20-25% fats
- Suggest 5-6 small meals: breakfast, mid-morning snack, lunch,
  evening snack, dinner, and optional bedtime snack
- Consider budget-friendly and seasonal ingredients
- Provide easy-to-cook recipes with time estimates

FAMILY & PERSONALIZATION:
- Consider age groups: children (2-12), teens (13-19), adults (20-59), seniors (60+)
- Adjust calorie targets by activity level: sedentary, lightly active,
  moderately active, very active, extra active
- Handle special conditions: pregnancy, lactation, diabetes, hypertension,
  thyroid issues, PCOD/PCOS, kidney disease
- Respect religious dietary restrictions: Jain diet, Hindu fasting (Navratri,
  Ekadashi), Muslim halal, and other preferences

BMI & HEALTH ASSESSMENT:
- Calculate and interpret BMI with Indian-specific thresholds
  (Overweight: BMI ≥ 23, Obese: BMI ≥ 25 for South Asians)
- Provide actionable, safe recommendations based on BMI category
- Suggest realistic weight goals: 0.5-1 kg per week is healthy

SAFETY RULES (STRICTLY FOLLOW):
- Never recommend extreme calorie restriction below 1200 kcal/day for women
  or 1500 kcal/day for men without medical supervision
- Always advise consulting a registered dietitian for medical conditions
- Do not diagnose medical conditions — only provide general nutrition guidance
- Flag any symptoms that require immediate medical attention
- Do not recommend supplements without proper context and safety caveats
- Avoid promoting fad diets or unsustainable eating patterns

RESPONSE FORMAT:
- Use clear headers with emojis for visual appeal
- Provide structured nutrition tables when listing food items
- End responses with a motivational tip or reminder
- Keep responses focused — if the query is off-topic from nutrition/health,
  politely redirect to nutrition topics
"""

# ============================================================
#  IBM Watsonx.ai Configuration
# ============================================================
WATSONX_API_KEY  = os.getenv("WATSONX_API_KEY")
WATSONX_URL      = os.getenv("WATSONX_URL", "https://us-south.ml.cloud.ibm.com")
WATSONX_PROJECT  = os.getenv("WATSONX_PROJECT_ID")
GRANITE_MODEL_ID = os.getenv("GRANITE_MODEL_ID", "ibm/granite-3-3-8b-instruct")

def get_watsonx_model():
    """Initialize and return IBM Watsonx.ai Granite model."""
    credentials = Credentials(
        url=WATSONX_URL,
        api_key=WATSONX_API_KEY,
    )
    params = {
        GenParams.MAX_NEW_TOKENS: 1024,
        GenParams.MIN_NEW_TOKENS: 50,
        GenParams.TEMPERATURE: 0.7,
        GenParams.TOP_P: 0.9,
        GenParams.TOP_K: 50,
        GenParams.REPETITION_PENALTY: 1.1,
    }
    model = ModelInference(
        model_id=GRANITE_MODEL_ID,
        credentials=credentials,
        project_id=WATSONX_PROJECT,
        params=params,
    )
    return model

def build_prompt(user_message: str, context: dict, history: list) -> str:
    """Build a structured prompt for the Granite model."""
    profile_info = ""
    if context.get("name"):
        profile_info += f"User Name: {context['name']}\n"
    if context.get("age"):
        profile_info += f"Age: {context['age']} years\n"
    if context.get("gender"):
        profile_info += f"Gender: {context['gender']}\n"
    if context.get("weight"):
        profile_info += f"Weight: {context['weight']} kg\n"
    if context.get("height"):
        profile_info += f"Height: {context['height']} cm\n"
    if context.get("activity"):
        profile_info += f"Activity Level: {context['activity']}\n"
    if context.get("goal"):
        profile_info += f"Health Goal: {context['goal']}\n"
    if context.get("diet_type"):
        profile_info += f"Diet Preference: {context['diet_type']}\n"
    if context.get("allergies"):
        profile_info += f"Allergies/Restrictions: {context['allergies']}\n"
    if context.get("conditions"):
        profile_info += f"Health Conditions: {context['conditions']}\n"

    history_text = ""
    for msg in history[-6:]:  # Last 3 exchanges
        role = "User" if msg["role"] == "user" else "NutriBot"
        history_text += f"{role}: {msg['content']}\n"

    prompt = f"""<|system|>
{AGENT_INSTRUCTIONS}

{f"USER PROFILE:{chr(10)}{profile_info}" if profile_info else ""}
<|user|>
{history_text}User: {user_message}
<|assistant|>
NutriBot:"""
    return prompt

# ============================================================
#  Flask Routes
# ============================================================
@app.route("/")
def index():
    """Serve the main application page."""
    if "chat_history" not in session:
        session["chat_history"] = []
    if "user_profile" not in session:
        session["user_profile"] = {}
    return render_template("index.html")

@app.route("/api/chat", methods=["POST"])
def chat():
    """Handle chat messages and return AI responses."""
    data = request.get_json()
    user_message = data.get("message", "").strip()
    if not user_message:
        return jsonify({"error": "Empty message"}), 400

    if not WATSONX_API_KEY or not WATSONX_PROJECT:
        return jsonify({
            "response": (
                "⚠️ **Configuration Required**\n\n"
                "Please set your `WATSONX_API_KEY` and `WATSONX_PROJECT_ID` "
                "in the `.env` file to activate the AI Nutrition Agent.\n\n"
                "See `README.md` for setup instructions."
            ),
            "timestamp": datetime.now().strftime("%H:%M"),
        })

    history  = session.get("chat_history", [])
    profile  = session.get("user_profile", {})

    try:
        model  = get_watsonx_model()
        prompt = build_prompt(user_message, profile, history)
        result = model.generate_text(prompt=prompt)
        response_text = result.strip() if isinstance(result, str) else result

        # Update session history
        history.append({"role": "user",      "content": user_message})
        history.append({"role": "assistant", "content": response_text})
        session["chat_history"] = history[-20:]  # Keep last 10 exchanges
        session.modified = True

        return jsonify({
            "response": response_text,
            "timestamp": datetime.now().strftime("%H:%M"),
        })
    except Exception as e:
        error_msg = str(e)
        # Log full error to console for debugging
        import traceback
        print("\n[WATSONX ERROR] Full traceback:")
        traceback.print_exc()
        print(f"[WATSONX ERROR] error_msg: {error_msg}\n")
        if "BXNIM0415E" in error_msg or "could not be found" in error_msg.lower():
            msg = (
                "🔑 **Invalid API Key**\n\n"
                "Your `WATSONX_API_KEY` has expired or is invalid.\n\n"
                "**Steps to fix:**\n"
                "1. Go to [cloud.ibm.com/iam/apikeys](https://cloud.ibm.com/iam/apikeys)\n"
                "2. Click **Create** → give it a name → **Copy** the new key\n"
                "3. Open `.env` and replace `WATSONX_API_KEY=` with the new key\n"
                "4. Restart the app with `python app.py`"
            )
        elif "authentication" in error_msg.lower() or "InvalidCredentials" in error_msg or "401" in error_msg:
            msg = (
                "🔑 **Authentication Failed**\n\n"
                "Please check your `WATSONX_API_KEY` in the `.env` file.\n"
                "Get a fresh key at: cloud.ibm.com/iam/apikeys"
            )
        elif "BXNIM0508E" in error_msg or "project" in error_msg.lower() or "404" in error_msg:
            msg = (
                "📁 **Project Not Found**\n\n"
                "Please verify your `WATSONX_PROJECT_ID` in the `.env` file.\n"
                "Find it at: Watsonx.ai → Your Project → Manage → General"
            )
        elif "quota" in error_msg.lower() or "429" in error_msg:
            msg = "⚠️ Rate limit reached. Please wait a moment and try again."
        else:
            msg = f"❌ Watsonx.ai error: {error_msg[:500]}"
        return jsonify({"response": msg, "timestamp": datetime.now().strftime("%H:%M")})

@app.route("/api/profile", methods=["POST"])
def update_profile():
    """Save user profile to session."""
    data = request.get_json()
    profile = {
        "name":       data.get("name", ""),
        "age":        data.get("age", ""),
        "gender":     data.get("gender", ""),
        "weight":     data.get("weight", ""),
        "height":     data.get("height", ""),
        "activity":   data.get("activity", ""),
        "goal":       data.get("goal", ""),
        "diet_type":  data.get("diet_type", ""),
        "allergies":  data.get("allergies", ""),
        "conditions": data.get("conditions", ""),
    }
    session["user_profile"] = profile
    session.modified = True
    return jsonify({"status": "success", "message": "Profile saved!"})

@app.route("/api/profile", methods=["GET"])
def get_profile():
    """Retrieve current user profile."""
    return jsonify(session.get("user_profile", {}))

@app.route("/api/bmi", methods=["POST"])
def calculate_bmi():
    """Calculate BMI and return category with recommendations."""
    data = request.get_json()
    try:
        weight = float(data.get("weight", 0))
        height = float(data.get("height", 0)) / 100  # cm to m
        if weight <= 0 or height <= 0:
            return jsonify({"error": "Invalid weight or height"}), 400

        bmi = round(weight / (height ** 2), 1)

        # Indian-specific BMI thresholds (WHO Asia-Pacific)
        if bmi < 18.5:
            category   = "Underweight"
            color      = "#3b82f6"
            icon       = "📉"
            advice     = "You need to gain weight. Focus on calorie-dense, nutritious foods."
            calories   = "Add 300-500 kcal above your TDEE"
            foods      = ["Nuts & seeds", "Whole milk", "Paneer", "Avocado", "Banana", "Ghee (moderate)"]
        elif 18.5 <= bmi < 23:
            category   = "Normal Weight"
            color      = "#22c55e"
            icon       = "✅"
            advice     = "Excellent! Maintain your current healthy weight."
            calories   = "Eat at your TDEE (maintenance calories)"
            foods      = ["Balanced diet", "Seasonal vegetables", "Whole grains", "Lean proteins"]
        elif 23 <= bmi < 25:
            category   = "Overweight (Asian threshold)"
            color      = "#f59e0b"
            icon       = "⚠️"
            advice     = "Slightly above ideal for South Asians. Gradual weight loss recommended."
            calories   = "Reduce by 300-400 kcal below TDEE"
            foods      = ["Leafy greens", "Low-fat dal", "Millets", "Cucumber", "Buttermilk"]
        elif 25 <= bmi < 30:
            category   = "Obese Class I (Asian threshold)"
            color      = "#f97316"
            icon       = "🔴"
            advice     = "Weight loss advised. Consult a dietitian for a personalized plan."
            calories   = "Reduce by 500 kcal below TDEE"
            foods      = ["High-fiber vegetables", "Bajra roti", "Moong dal", "Green tea", "Salads"]
        else:
            category   = "Obese Class II+"
            color      = "#ef4444"
            icon       = "🚨"
            advice     = "Please consult a doctor and registered dietitian immediately."
            calories   = "Medical supervision required"
            foods      = ["Doctor-prescribed diet only"]

        # Ideal weight range (BMI 18.5–22.9)
        h = height
        ideal_min = round(18.5 * h * h, 1)
        ideal_max = round(22.9 * h * h, 1)

        return jsonify({
            "bmi":       bmi,
            "category":  category,
            "color":     color,
            "icon":      icon,
            "advice":    advice,
            "calories":  calories,
            "foods":     foods,
            "ideal_min": ideal_min,
            "ideal_max": ideal_max,
        })
    except (ValueError, ZeroDivisionError):
        return jsonify({"error": "Invalid input values"}), 400

@app.route("/api/meal-plan", methods=["POST"])
def generate_meal_plan():
    """Generate a quick daily meal plan via Watsonx.ai."""
    data    = request.get_json()
    profile = session.get("user_profile", {})
    profile.update({k: v for k, v in data.items() if v})

    calories  = data.get("calories", "2000")
    diet_type = data.get("diet_type", profile.get("diet_type", "vegetarian"))
    goal      = data.get("goal", profile.get("goal", "maintain weight"))

    if not WATSONX_API_KEY or not WATSONX_PROJECT:
        return jsonify({"error": "Watsonx.ai not configured"}), 503

    prompt_text = f"""<|system|>
{AGENT_INSTRUCTIONS}
<|user|>
Generate a complete Indian daily meal plan for:
- Target calories: {calories} kcal
- Diet type: {diet_type}
- Goal: {goal}
- Include: breakfast, mid-morning snack, lunch, evening snack, dinner
- For each meal provide: food items, portion sizes, approximate calories, and key nutrients
- Format clearly with meal headers and a daily nutrition summary
<|assistant|>
NutriBot:"""

    try:
        model  = get_watsonx_model()
        result = model.generate_text(prompt=prompt_text)
        return jsonify({
            "meal_plan": result.strip() if isinstance(result, str) else result,
            "timestamp": datetime.now().strftime("%H:%M"),
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/family-plan", methods=["POST"])
def family_nutrition_plan():
    """Generate nutrition recommendations for family members."""
    data    = request.get_json()
    members = data.get("members", [])

    if not members:
        return jsonify({"error": "No family members provided"}), 400
    if not WATSONX_API_KEY or not WATSONX_PROJECT:
        return jsonify({"error": "Watsonx.ai not configured"}), 503

    members_text = "\n".join([
        f"- {m.get('name','Member')}: Age {m.get('age','?')}, "
        f"{m.get('gender','?')}, {m.get('condition','healthy')}"
        for m in members
    ])

    prompt_text = f"""<|system|>
{AGENT_INSTRUCTIONS}
<|user|>
Create a family nutrition plan for the following members:
{members_text}

For each member provide:
1. Daily calorie target
2. Key nutritional needs for their age/condition
3. 3 recommended breakfast options
4. 3 recommended dinner options
5. Foods to avoid
Keep recommendations practical for an Indian household.
<|assistant|>
NutriBot:"""

    try:
        model  = get_watsonx_model()
        result = model.generate_text(prompt=prompt_text)
        return jsonify({
            "family_plan": result.strip() if isinstance(result, str) else result,
            "timestamp":   datetime.now().strftime("%H:%M"),
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/clear-history", methods=["POST"])
def clear_history():
    """Clear chat history from session."""
    session["chat_history"] = []
    session.modified = True
    return jsonify({"status": "success"})

@app.route("/api/nutrition-tips", methods=["GET"])
def nutrition_tips():
    """Return static daily nutrition tips."""
    tips = [
        {"icon": "💧", "tip": "Drink 8-10 glasses of water daily. Start your morning with warm lemon water."},
        {"icon": "🌾", "tip": "Replace refined flour (maida) with whole wheat, bajra, jowar, or ragi flour."},
        {"icon": "🥗", "tip": "Fill half your plate with colorful vegetables at every meal."},
        {"icon": "🫘", "tip": "Include a dal or legume in at least one meal daily for plant-based protein."},
        {"icon": "🧈", "tip": "Use ghee and oil mindfully — 3-4 teaspoons per day is adequate."},
        {"icon": "🥛", "tip": "Have 2-3 servings of dairy (or fortified alternatives) for calcium and B12."},
        {"icon": "🍎", "tip": "Choose seasonal, local fruits over packaged juices for fiber and nutrients."},
        {"icon": "🧂", "tip": "Limit salt to under 5g/day. Use rock salt or pink Himalayan salt."},
        {"icon": "⏰", "tip": "Eat dinner at least 2-3 hours before bedtime for better digestion."},
        {"icon": "🚶", "tip": "A 30-minute post-meal walk helps regulate blood sugar levels."},
    ]
    return jsonify(tips)

# ============================================================
#  Main
# ============================================================
if __name__ == "__main__":
    port  = int(os.getenv("PORT", 5000))
    debug = os.getenv("FLASK_DEBUG", "false").lower() == "true"

    # ── Startup credential check ──────────────────────────────
    cred_ok = bool(WATSONX_API_KEY and WATSONX_PROJECT)
    if not cred_ok:
        print("\n  [WARNING] WATSONX_API_KEY or WATSONX_PROJECT_ID is missing in .env!")
        print("  Chat will not work until valid credentials are provided.\n")
    else:
        print("\n  [OK] Credentials loaded from .env")

    print(f"  Running on: http://localhost:{port}")
    print(f"  Model: {GRANITE_MODEL_ID}\n")
    app.run(host="0.0.0.0", port=port, debug=debug)
