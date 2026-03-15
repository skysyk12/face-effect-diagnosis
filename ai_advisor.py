"""
AI Advisor - Multi-Model Support for Lumina

Supports: Qwen, Gemini (Google), DeepSeek
"""

import base64
import json
import mimetypes
import os
import urllib.error
import urllib.parse
import urllib.request

import streamlit as st
from dotenv import load_dotenv

import database
from utils import image_utils

load_dotenv()

# ===== Model Configuration =====
# Sources:
# - Gemini: https://ai.google.dev/gemini-api/docs/models
# - DeepSeek: https://api-docs.deepseek.com/quick_start/pricing

AVAILABLE_MODELS = {
    "qwen": {
        "name": "Qwen",
        "models": [
            {
                "id": "qwen-vl-max-latest",
                "name": "Qwen VL Max Latest",
                "desc": "Top-tier Qwen multimodal model | Best for image understanding",
                "multimodal": True,
                "context": "Long context",
                "free": False
            },
            {
                "id": "qwen3-vl-plus",
                "name": "Qwen3 VL Plus",
                "desc": "Strong multimodal model | Better cost-performance",
                "multimodal": True,
                "context": "Long context",
                "free": False
            },
            {
                "id": "qwen3.5-plus",
                "name": "Qwen 3.5 Plus",
                "desc": "High quality general model | Good for conversation & extraction",
                "multimodal": False,
                "context": "Long context",
                "free": False
            },
        ]
    },
    "gemini": {
        "name": "Gemini (Google)",
        "models": [
            {
                "id": "gemini-2.5-flash",
                "name": "Gemini 2.5 Flash",
                "desc": "Fast & capable | Free tier available",
                "multimodal": True,
                "context": "1M tokens",
                "free": True
            },
            {
                "id": "gemini-2.5-pro",
                "name": "Gemini 2.5 Pro",
                "desc": "Reasoning capable | Free tier available",
                "multimodal": True,
                "context": "1M tokens",
                "free": True
            },
        ]
    },
    "deepseek": {
        "name": "DeepSeek",
        "models": [
            {
                "id": "deepseek-chat",
                "name": "DeepSeek Chat (V3)",
                "desc": "Official API chat model | 128K context",
                "multimodal": False,
                "context": "128K tokens",
                "free": False
            },
            {
                "id": "deepseek-reasoner",
                "name": "DeepSeek Reasoner (R1)",
                "desc": "Official API reasoning model | Chain-of-thought capable",
                "multimodal": False,
                "context": "128K tokens",
                "free": False
            },
        ]
    }
}

# Default settings
_DEFAULT_PROVIDER = "qwen"
_DEFAULT_MODEL = os.getenv("QWEN_MODEL", "qwen-vl-max-latest")
_DEFAULT_TIMEOUT = 60


def get_current_model():
    """Get current model from session state or defaults."""
    if "ai_provider" not in st.session_state:
        st.session_state.ai_provider = _DEFAULT_PROVIDER
    if "ai_model" not in st.session_state:
        st.session_state.ai_model = _DEFAULT_MODEL
    if st.session_state.ai_provider == "qwen" and st.session_state.ai_model == "qwen3.5-plus" and not st.session_state.get("qwen_model_auto_upgraded"):
        st.session_state.ai_model = "qwen-vl-max-latest"
        st.session_state.qwen_model_auto_upgraded = True
    return st.session_state.ai_provider, st.session_state.ai_model


def set_model(provider: str, model: str):
    """Set the current model."""
    st.session_state.ai_provider = provider
    st.session_state.ai_model = model


def get_model_meta(provider: str, model: str) -> dict:
    info = AVAILABLE_MODELS.get(provider, {})
    for item in info.get("models", []):
        if item.get("id") == model:
            return item
    return {}


# ===== Gemini API =====
_GEMINI_PROXY_URL = "https://gemini-proxy.sunyongkang.workers.dev"

def _gemini_should_use_proxy() -> bool:
    val = os.getenv("GEMINI_API_ENDPOINT") or os.getenv("GEMINI_PROXY_ENDPOINT")
    if not val:
        return False
    normalized = val.strip().lower()
    if normalized in {"0", "false", "off", "none"}:
        return False
    return True


def _gemini_get_base_url(api_version: str = "v1beta") -> str:
    if _gemini_should_use_proxy():
        proxy_url = os.getenv("GEMINI_API_ENDPOINT") or os.getenv("GEMINI_PROXY_ENDPOINT") or _GEMINI_PROXY_URL
        host = proxy_url.strip().removeprefix("https://").removeprefix("http://").split("/")[0]
        return f"https://{host}/{api_version}"
    return f"https://generativelanguage.googleapis.com/{api_version}"


def _gemini_call(payload: dict, model: str, timeout: int | None = None) -> tuple[str, bool]:
    """Call Gemini API. Returns (response_text, success)."""
    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        return "Error: GOOGLE_API_KEY not found in environment", False

    base_url = _gemini_get_base_url()
    url = f"{base_url}/models/{model}:generateContent?key={api_key}"

    try:
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(url, data=data, method="POST",
                                     headers={"Content-Type": "application/json"})

        effective_timeout = timeout or _DEFAULT_TIMEOUT
        with urllib.request.urlopen(req, timeout=effective_timeout) as resp:
            result = json.loads(resp.read().decode("utf-8"))
            candidates = result.get("candidates", [])
            if candidates:
                parts = candidates[0].get("content", {}).get("parts", [])
                texts = [p.get("text", "") for p in parts if p.get("text")]
                return "\n".join(texts), True
            return "No response from Gemini", False

    except urllib.error.HTTPError as e:
        error_body = e.read().decode("utf-8", errors="replace")
        return f"Gemini API Error ({e.code}): {error_body[:500]}", False
    except Exception as e:
        return f"Gemini Error: {str(e)}", False


# ===== DeepSeek API =====
def _deepseek_call(messages: list, model: str, timeout: int | None = None) -> tuple[str, bool]:
    """Call DeepSeek API. Returns (response_text, success)."""
    api_key = os.getenv("DEEPSEEK_API_KEY")
    if not api_key:
        return "Error: DEEPSEEK_API_KEY not found in environment", False

    url = "https://api.deepseek.com/chat/completions"

    payload = {
        "model": model,
        "messages": messages,
        "stream": False
    }

    try:
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(url, data=data, method="POST", headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}"
        })

        effective_timeout = timeout or _DEFAULT_TIMEOUT
        with urllib.request.urlopen(req, timeout=effective_timeout) as resp:
            result = json.loads(resp.read().decode("utf-8"))
            choices = result.get("choices", [])
            if choices:
                return choices[0].get("message", {}).get("content", ""), True
            return "No response from DeepSeek", False

    except urllib.error.HTTPError as e:
        error_body = e.read().decode("utf-8", errors="replace")
        return f"DeepSeek API Error ({e.code}): {error_body[:500]}", False
    except Exception as e:
        return f"DeepSeek Error: {str(e)}", False


# ===== Qwen API =====
def _qwen_call(messages: list, model: str, timeout: int | None = None) -> tuple[str, bool]:
    """Call Qwen API. Returns (response_text, success)."""
    api_key = os.getenv("DASHSCOPE_API_KEY") or os.getenv("QWEN_API_KEY")
    if not api_key:
        return "Error: DASHSCOPE_API_KEY (or QWEN_API_KEY) not found in environment", False

    url = os.getenv("QWEN_API_ENDPOINT", "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions")

    payload = {
        "model": model,
        "messages": messages,
        "stream": False
    }

    try:
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(url, data=data, method="POST", headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}"
        })

        effective_timeout = timeout or _DEFAULT_TIMEOUT
        with urllib.request.urlopen(req, timeout=effective_timeout) as resp:
            result = json.loads(resp.read().decode("utf-8"))
            choices = result.get("choices", [])
            if choices:
                return choices[0].get("message", {}).get("content", ""), True
            return "No response from Qwen", False

    except urllib.error.HTTPError as e:
        error_body = e.read().decode("utf-8", errors="replace")
        return f"Qwen API Error ({e.code}): {error_body[:500]}", False
    except Exception as e:
        return f"Qwen Error: {str(e)}", False


def _qwen_supports_multimodal(model: str) -> bool:
    normalized = (model or "").lower()
    return any(tag in normalized for tag in ["vl", "qvq", "omni"])


def _qwen_user_content_from_message(message: str, image_paths: list | None, model: str):
    if not image_paths or not _qwen_supports_multimodal(model):
        return message
    content = [{"type": "text", "text": message}]
    for img_path in image_paths:
        if not os.path.exists(img_path):
            continue
        try:
            img_data = image_utils.encode_image_to_base64(img_path)
            if not img_data:
                continue
            mime = "image/jpeg"
            content.append({"type": "image_url", "image_url": {"url": f"data:{mime};base64,{img_data}"}})
        except Exception:
            continue
    return content


# ===== Unified Chat Interface =====
def chat_with_ai(message: str, system_prompt: str = None, image_paths: list = None, timeout: int | None = None) -> str:
    """
    Send a message to the current AI model.
    Returns the response text.
    """
    provider, model = get_current_model()

    if provider == "qwen":
        return _chat_qwen(message, system_prompt, model, image_paths, timeout)
    elif provider == "gemini":
        return _chat_gemini(message, system_prompt, image_paths, model, timeout)
    elif provider == "deepseek":
        return _chat_deepseek(message, system_prompt, model, timeout)
    else:
        return f"Unknown provider: {provider}"


def _chat_gemini(message: str, system_prompt: str, image_paths: list, model: str, timeout: int | None = None) -> str:
    """Chat using Gemini."""
    parts = [{"text": message}]

    # Add images if provided
    if image_paths:
        for img_path in image_paths:
            if os.path.exists(img_path):
                try:
                    img_data = image_utils.encode_image_to_base64(img_path)
                    if not img_data:
                        continue
                    parts.append({
                        "inline_data": {
                            "mime_type": "image/jpeg",
                            "data": img_data
                        }
                    })
                except Exception as e:
                    parts.append({"text": f"[Error loading image: {e}]"})

    payload = {
        "contents": [{"role": "user", "parts": parts}]
    }

    if system_prompt:
        payload["systemInstruction"] = {"parts": [{"text": system_prompt}]}

    response, success = _gemini_call(payload, model, timeout=timeout)
    return response


def _chat_deepseek(message: str, system_prompt: str, model: str, timeout: int | None = None) -> str:
    """Chat using DeepSeek."""
    messages = []

    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})

    messages.append({"role": "user", "content": message})

    response, success = _deepseek_call(messages, model, timeout=timeout)
    return response


def _chat_qwen(message: str, system_prompt: str, model: str, image_paths: list = None, timeout: int | None = None) -> str:
    """Chat using Qwen."""
    messages = []

    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})

    user_content = _qwen_user_content_from_message(message, image_paths, model)
    messages.append({"role": "user", "content": user_content})

    response, success = _qwen_call(messages, model, timeout=timeout)
    return response


# ===== Skin Analysis Functions =====
def extract_skin_metrics(image_path: str, timeout: int | None = None) -> dict:
    """
    Analyzes an image to extract structured skin metrics.
    Returns a dictionary with keys: redness (int), acne_count (int), summary (str).
    """
    provider, model = get_current_model()

    prompt = """
    你现在是一个皮肤图像解析接口。请分析这张照片，并严格按以下 JSON 格式输出，不要有任何多余文字：
    {
      "redness": int (0-10),
      "acne_count": int,
      "summary": string (简短描述皮肤状况)
    }
    """

    if provider == "gemini":
        # Gemini can analyze images directly
        try:
            img_data = image_utils.encode_image_to_base64(image_path)
            if not img_data:
                return None

            payload = {
                "generationConfig": {"responseMimeType": "application/json"},
                "contents": [{
                    "role": "user",
                    "parts": [
                        {"text": prompt.strip()},
                        {"inline_data": {"mime_type": "image/jpeg", "data": img_data}}
                    ]
                }]
            }

            response, success = _gemini_call(payload, model, timeout=timeout)
            if success:
                try:
                    return json.loads(response)
                except json.JSONDecodeError:
                    print(f"Failed to parse JSON: {response}")
                    return None
            return None

        except Exception as e:
            print(f"Error analyzing image: {e}")
            return None

    elif provider == "qwen":
        if not _qwen_supports_multimodal(model):
            return {
                "redness": 5,
                "acne_count": 0,
                "summary": "Current Qwen model is text-only. Switch to qwen-vl-max-latest."
            }
        try:
            user_content = _qwen_user_content_from_message(prompt.strip(), [image_path], model)
            messages = [
                {"role": "system", "content": "Return JSON only."},
                {"role": "user", "content": user_content}
            ]
            response, success = _qwen_call(messages, model, timeout=timeout)
            if not success:
                return None
            try:
                return json.loads(response)
            except Exception:
                start = response.index("{")
                end = response.rindex("}") + 1
                return json.loads(response[start:end])
        except Exception:
            return None

    elif provider == "deepseek":
        # Text-only providers don't support image analysis directly
        return {
            "redness": 5,
            "acne_count": 0,
            "summary": "Current model does not support image analysis. Please switch to Gemini for photo analysis."
        }

    return None


def detect_face_side(image_path: str, timeout: int | None = None) -> str:
    provider, model = get_current_model()
    if provider == "deepseek":
        return "unknown"
    if provider == "qwen" and not _qwen_supports_multimodal(model):
        return "unknown"
    prompt = "请判断照片是左脸还是右脸，只输出 left 或 right 或 unknown"
    response = chat_with_ai(prompt, "", [image_path], timeout=timeout)
    normalized = (response or "").strip().lower()
    if "left" in normalized and "right" in normalized:
        return "unknown"
    if "left" in normalized or "左" in normalized:
        return "left"
    if "right" in normalized or "右" in normalized:
        return "right"
    if normalized in {"left", "right", "unknown"}:
        return normalized
    return "unknown"


def analyze_skin_trends(days=30):
    """
    Fetches recent data and formats it for the LLM.
    Returns a string representation of the data AND a list of recent image paths.
    """
    df = database.get_logs(days=days)

    if df.empty:
        return "No historical data available.", []

    records = []
    recent_images = []
    found_images = False

    for _, row in df.iterrows():
        img_left = row.get('image_path_left')
        img_right = row.get('image_path_right')
        extra_imgs_raw = row.get('extra_images')

        if not found_images:
            current_imgs = []
            if img_left and os.path.exists(img_left):
                current_imgs.append(img_left)
            if img_right and os.path.exists(img_right):
                current_imgs.append(img_right)

            if extra_imgs_raw:
                try:
                    extras = json.loads(extra_imgs_raw)
                    if isinstance(extras, list):
                        for p in extras:
                            if os.path.exists(p):
                                current_imgs.append(p)
                except Exception:
                    pass

            if current_imgs:
                recent_images = current_imgs
                found_images = True

        record = {
            "date": str(row['date']),
            "redness": row['redness_score'],
            "acne": row['acne_count'],
            "sleep": row['sleep_hours'],
            "triggers": row['diet_tags'],
            "notes": row['skin_notes'],
        }
        records.append(record)

    context_str = json.dumps(records, indent=2, ensure_ascii=False)
    return context_str, recent_images


def get_skin_advice(user_query: str, context_data: str, chat_history: list = None, image_paths: list = None) -> str:
    """
    Get skin advice from AI with context.
    """
    system_prompt = f"""
    You are Dr. Derma, an empathetic and highly skilled Expert Dermatologist AI.
    Your goal is to help the user manage acne and facial redness.

    USER HISTORY DATA:
    {context_data}

    TASKS:
    1. Analyze correlations between lifestyle factors (sleep, diet) and skin condition.
    2. If images are provided, analyze visual indicators of skin health.
    3. Provide actionable, data-driven advice.

    Respond in a friendly, professional manner. Use the user's language (Chinese or English).
    """

    return chat_with_ai(user_query, system_prompt, image_paths)


# ===== AI Quick Log - Conversational Data Entry =====
def get_quick_log_response(user_message: str, conversation_history: list, image_context: str = "", image_paths: list | None = None, user_archive_context: str = "") -> tuple[str, dict]:
    """
    Handle conversational logging. AI asks questions to gather skin log data.
    Returns (ai_response, extracted_data).

    extracted_data will contain any data the AI extracted, like:
    {
        "redness": 6,
        "acne_count": 3,
        "sleep_hours": 7.5,
        "triggers": ["sugar", "stress"],
        "notes": "...",
        "complete": True/False
    }
    """
    image_context_block = ""
    if image_context:
        image_context_block = f"""

以下是用户刚上传图片后由视觉分析得到的结果（可直接作为事实参考）：
{image_context}
"""
    user_archive_block = ""
    if user_archive_context:
        user_archive_block = f"""

以下是该用户过往档案摘要（跨会话记忆），请先阅读并结合本轮对话：
{user_archive_context}
"""

    system_prompt = f"""
你是 Lumina 的全自动皮肤记录助手。你要主动引导用户完成“最少输入”的记录流程。

当前阶段必需信息只有：
1. 泛红程度 (0-10分)
2. 痘痘数量
3. 症状备注（刺痛/干痒/爆痘部位等）

可选信息：
- log_date（YYYY-MM-DD，不给则默认今天）
- 睡眠时长
- 触发因素（糖分、压力、熬夜、新产品等）

对话策略：
- 语气简洁、明确、可执行
- 一次只问 1 个关键缺失信息
- 如果用户描述模糊，帮他快速量化
- 只要“必需信息”齐全就结束并输出结构化数据

当必需信息齐全时，在回复末尾输出：
[LOG_DATA]
{{"redness": 数字, "acne_count": 数字, "notes": "症状总结", "log_date": "YYYY-MM-DD或空字符串", "sleep_hours": 数字, "triggers": ["列表"], "complete": true}}
[/LOG_DATA]

信息不完整时，不要输出 [LOG_DATA]，继续追问。
{image_context_block}
{user_archive_block}
"""

    # Build conversation for API
    provider, model = get_current_model()

    if provider == "gemini":
        # Build Gemini format
        contents = []
        for msg in conversation_history:
            role = "user" if msg["role"] == "user" else "model"
            contents.append({"role": role, "parts": [{"text": msg["content"]}]})
        final_parts = [{"text": user_message}]
        if image_paths:
            for img_path in image_paths:
                if os.path.exists(img_path):
                    try:
                        with open(img_path, "rb") as f:
                            img_data = base64.b64encode(f.read()).decode("utf-8")
                        mime_type, _ = mimetypes.guess_type(img_path)
                        final_parts.append({
                            "inline_data": {
                                "mime_type": mime_type or "image/jpeg",
                                "data": img_data
                            }
                        })
                    except Exception:
                        pass
        contents.append({"role": "user", "parts": final_parts})

        payload = {
            "contents": contents,
            "systemInstruction": {"parts": [{"text": system_prompt}]}
        }

        response, success = _gemini_call(payload, model)

    elif provider == "deepseek":
        messages = [{"role": "system", "content": system_prompt}]
        if image_context:
            messages.append({"role": "system", "content": f"Image analysis context:\n{image_context}"})
        for msg in conversation_history:
            messages.append({"role": msg["role"], "content": msg["content"]})
        messages.append({"role": "user", "content": user_message})

        response, success = _deepseek_call(messages, model)
    else:  # qwen
        messages = [{"role": "system", "content": system_prompt}]
        if image_context:
            messages.append({"role": "system", "content": f"Image analysis context:\n{image_context}"})
        for msg in conversation_history:
            messages.append({"role": msg["role"], "content": msg["content"]})
        user_content = _qwen_user_content_from_message(user_message, image_paths, model)
        messages.append({"role": "user", "content": user_content})

        response, success = _qwen_call(messages, model)

    # Extract data if present
    extracted_data = {}
    if "[LOG_DATA]" in response and "[/LOG_DATA]" in response:
        try:
            start = response.index("[LOG_DATA]") + len("[LOG_DATA]")
            end = response.index("[/LOG_DATA]")
            json_str = response[start:end].strip()
            extracted_data = json.loads(json_str)
            # Remove the data marker from response
            response = response[:response.index("[LOG_DATA]")].strip()
        except Exception:
            pass

    return response, extracted_data


def extract_profile_update(user_message: str, ai_response: str, conversation_history: list, image_context: str = "") -> dict:
    prompt = f"""
你是用户档案提炼器。请从以下对话中提炼“已明确”的长期有用信息，返回 JSON，不要多余文字。

用户本轮输入：
{user_message}

AI本轮回复：
{ai_response}

历史对话：
{json.dumps(conversation_history[-10:], ensure_ascii=False)}

图片分析文字：
{image_context or ""}

输出 JSON schema:
{{
  "symptoms": [string],
  "triggers": [string],
  "routines": [string],
  "products": [string],
  "goals": [string],
  "preferences": [string],
  "risk_notes": [string],
  "latest_state": string,
  "follow_up": [string]
}}
"""
    provider, model = get_current_model()
    response = ""
    if provider == "gemini":
        payload = {
            "generationConfig": {"responseMimeType": "application/json"},
            "contents": [{"role": "user", "parts": [{"text": prompt.strip()}]}]
        }
        response, success = _gemini_call(payload, model)
    elif provider == "deepseek":
        messages = [{"role": "system", "content": "Return JSON only."}, {"role": "user", "content": prompt.strip()}]
        response, success = _deepseek_call(messages, model)
    else:
        messages = [{"role": "system", "content": "Return JSON only."}, {"role": "user", "content": prompt.strip()}]
        response, success = _qwen_call(messages, model)

    if not response:
        return {}
    try:
        data = json.loads(response)
        if isinstance(data, dict):
            return data
    except Exception:
        pass
    try:
        start = response.index("{")
        end = response.rindex("}") + 1
        data = json.loads(response[start:end])
        if isinstance(data, dict):
            return data
    except Exception:
        return {}
    return {}
