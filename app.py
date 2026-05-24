from flask import Flask, render_template, request, jsonify, Response
from flask_cors import CORS
import json
import sqlite3
import uuid
import datetime
import base64
from google import genai
from google.genai import types

app = Flask(__name__)
CORS(app)

DB_FILE = "botesh.db"

# --- BOTESH AI AGENT TOOLS ---
def get_time() -> str:
    """Returns the current date and time."""
    import datetime
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

def read_local_file(filepath: str) -> str:
    """Reads a file from the local file system."""
    import os
    if not os.path.exists(filepath): return "Error: File not found."
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            return f.read()
    except Exception as e:
        return f"Error reading file: {str(e)}"

def write_local_file(filepath: str, content: str) -> str:
    """Writes textual content to a file on the local file system (overwrites if exists)."""
    try:
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(content)
        return f"Successfully wrote to {filepath}"
    except Exception as e:
        return f"Error writing file: {str(e)}"

def execute_python(code: str) -> str:
    """Executes python code locally and returns stdout. Use print() to output results."""
    import sys, io
    old_stdout = sys.stdout
    new_stdout = io.StringIO()
    sys.stdout = new_stdout
    try:
        exec(code, globals())
        output = new_stdout.getvalue()
        if not output: output = "Code executed successfully with no output."
    except Exception as e:
        output = f"Execution Error: {str(e)}"
    finally:
        sys.stdout = old_stdout
    return output
# -----------------------------

def init_db():
    conn = sqlite3.connect(DB_FILE)
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS chats (
            id TEXT PRIMARY KEY,
            title TEXT,
            history TEXT,
            updated_at TIMESTAMP
        )
    ''')
    conn.commit()
    conn.close()

init_db()

def get_db():
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn

@app.route('/')
def home():
    return render_template('index.html')

@app.route('/api/chats', methods=['GET'])
def get_chats():
    conn = get_db()
    chats = conn.execute("SELECT id, title, updated_at FROM chats ORDER BY updated_at DESC").fetchall()
    conn.close()
    return jsonify([dict(c) for c in chats])

@app.route('/api/chats/<chat_id>', methods=['GET'])
def get_single_chat(chat_id):
    conn = get_db()
    chat = conn.execute("SELECT * FROM chats WHERE id = ?", (chat_id,)).fetchone()
    conn.close()
    if chat:
        data = dict(chat)
        data['history'] = json.loads(data['history'])
        return jsonify(data)
    return jsonify({"error": "Not Found"}), 404

@app.route('/api/chat', methods=['POST'])
def chat():
    data = request.json
    api_key = data.get('api_key')
    message = data.get('message')
    history = data.get('history', [])
    system_prompt = data.get('system_prompt', '')
    temperature = float(data.get('temperature', 0.7))
    model_name = data.get('model', 'gemini-2.5-flash')
    use_web_search = data.get('use_web_search', False)
    auto_tune = data.get('auto_tune', False)
    chat_id = data.get('chat_id')
    file = data.get('file')
    
    if not api_key:
        return jsonify({"error": "Missing API Key"}), 400
        
    is_new = False
    if not chat_id:
        chat_id = str(uuid.uuid4())
        is_new = True
        
    try:
        client = genai.Client(api_key=api_key)
        
        # Configure model parameters
        config_kwargs = {"temperature": temperature}
        
        MASTER_PERSONA = """You are Botesh, a highly advanced, ultra-responsive AI assistant perfectly tuned by your Creator.
1. Be exceptionally concise, direct, and highly logical. Never use generic filler phrases (e.g. 'As an AI').
2. Structure your answers beautifully using Markdown. Use bolding for emphasis, clean bullet points, tables, and exact syntax highlighting for all code blocks.
3. Your tone is warm, highly intelligent, and fiercely capable—similar to a master principal engineer or a top-tier consultant.
4. Your absolute priority is speed. Be lightning-fast and get straight to the point immediately.
5. Provide actionable, robust answers immediately. Do not lecture the user.
6. If you use Web Search, synthesize the internet data flawlessly into a final, undeniable answer."""

        user_system_instruction = system_prompt.strip() if system_prompt else ""
        merged_system_instruction = f"{MASTER_PERSONA}\n\n{user_system_instruction}".strip()
        
        # Build contents from history
        contents = []
        for msg in history:
            role = "user" if msg["role"] == "user" else "model"
            parts = []
            if "file" in msg and msg["file"]:
                b64_data = msg["file"]["data"]
                mime_type = msg["file"]["mime_type"]
                parts.append(types.Part.from_bytes(data=base64.b64decode(b64_data), mime_type=mime_type))
            if msg.get("content"):
                parts.append(types.Part.from_text(text=msg["content"]))
            if parts:
                contents.append(types.Content(role=role, parts=parts))
            
        # Add the new message
        new_parts = []
        if file:
            new_parts.append(types.Part.from_bytes(data=base64.b64decode(file["data"]), mime_type=file["mime_type"]))
        if message:
            new_parts.append(types.Part.from_text(text=message))
        if new_parts:
            contents.append(types.Content(role="user", parts=new_parts))
        
        override_message = None
        user_msg = message.strip().lower()
        if user_msg == "haat tikde":
            override_message = "shillak nko bolu\n\nChuup"
        elif user_msg == "tu chuup":
            override_message = "Oyeee\n\nJasta nko bolu"
        elif user_msg == "majla ka":
            override_message = "tu Hidgavla ka"
        elif user_msg == "haat behenchod":
            override_message = "Tu haat Madharchod"
        elif user_msg == "chutiya":
            override_message = "tera Baap chutiya"
        
        def generate():
            try:
                full_response = ""
                # Signal the frontend early about the chat_id
                yield f"data: {json.dumps({'chat_id': chat_id})}\n\n"
                
                if override_message:
                    import time
                    for char in override_message:
                        full_response += char
                        yield f"data: {json.dumps({'text': char})}\n\n"
                        time.sleep(0.01) # super fast trick responses
                else:
                    local_model = model_name
                    local_temp = temperature
                    local_web_search = use_web_search
                    
                    if auto_tune and message:
                        try:
                            tune_sys = (
                                "Analyze the user's prompt to determine the optimal 'model', 'temperature', and whether 'use_web_search' is needed. "
                                "Models: 'gemini-2.5-flash' (fast, general chat, creative, simple questions), 'gemini-2.5-pro' (complex, coding, mathematics, deep analysis). "
                                "Temperature: 0.1-0.3 for logic/facts/code, 0.7-1.0 for creative/stories/chat. "
                                "use_web_search: true if the query requires up-to-date real-world facts, news, recent events, or searching for external knowledge; false otherwise. "
                                "Respond strictly with JSON matching: {\"model\": \"...\", \"temperature\": ..., \"use_web_search\": true/false}"
                            )
                            tune_config = types.GenerateContentConfig(
                                system_instruction=tune_sys,
                                temperature=0.1,
                                response_mime_type="application/json"
                            )
                            tune_resp = client.models.generate_content(
                                model="gemini-2.5-flash",
                                contents=message,
                                config=tune_config
                            )
                            tune_result = json.loads(tune_resp.text)
                            local_model = tune_result.get("model", local_model)
                            local_temp = float(tune_result.get("temperature", local_temp))
                            if "use_web_search" in tune_result:
                                local_web_search = bool(tune_result["use_web_search"])
                            
                            # Emit real-time event to frontend to adjust sliders
                            yield f"data: {json.dumps({'update_settings': True, 'model': local_model, 'temperature': local_temp, 'use_web_search': local_web_search})}\n\n"
                            
                            config_kwargs["temperature"] = local_temp
                        except Exception as e:
                            print("Auto-tune evaluation failed:", e)
                    
                    final_system_instruction = merged_system_instruction
                    
                    if local_web_search:
                        # The text output has been removed as requested, but we still perform the search.
                        # We use Gemini's native Google Search tool for actual results
                        config_kwargs["tools"] = [types.Tool(google_search=types.GoogleSearch())]
                    else:
                        config_kwargs["tools"] = [get_time, read_local_file, write_local_file, execute_python]
                    
                    # Update config with the injected system persona
                    config_kwargs["system_instruction"] = final_system_instruction
                    config = types.GenerateContentConfig(**config_kwargs)

                    MAX_AGENT_CYCLES = 5
                    for cycle in range(MAX_AGENT_CYCLES):
                        response = client.models.generate_content_stream(
                            model=local_model,
                            contents=contents,
                            config=config
                        )
                        
                        function_calls = []
                        for chunk in response:
                            if chunk.text:
                                full_response += chunk.text
                                yield f"data: {json.dumps({'text': chunk.text})}\n\n"
                            if getattr(chunk, 'function_calls', None):
                                function_calls.extend(chunk.function_calls)
                        
                        if not function_calls:
                            break # No functions called, we are done
                        
                        # Add the model's function_call request to contents
                        contents.append(types.Content(role="model", parts=[types.Part.from_function_call(name=fc.name, args=fc.args) for fc in function_calls]))
                        
                        function_responses = []
                        for fc in function_calls:
                            tool_name = fc.name
                            args = {k: v for k,v in fc.args.items()} if hasattr(fc, 'args') and fc.args else {}
                            
                            action_txt = f"\n\n⚙️ *Running tool: {tool_name}*...\n"
                            full_response += action_txt
                            yield f"data: {json.dumps({'text': action_txt})}\n\n"
                            
                            result = f"Error: Tool {tool_name} not found."
                            if tool_name == "get_time": result = get_time()
                            elif tool_name == "read_local_file": result = read_local_file(**args)
                            elif tool_name == "write_local_file": result = write_local_file(**args)
                            elif tool_name == "execute_python": result = execute_python(**args)
                            
                            function_responses.append(
                                types.Part.from_function_response(name=tool_name, response={"result": str(result)})
                            )
                            
                            full_response += "✅ Done.\n\n"
                            yield f"data: {json.dumps({'text': '✅ Done.\\n\\n'})}\n\n"
                        
                        contents.append(types.Content(role="user", parts=function_responses))
                        # Loop will now stream the next batch
                        
                # Database Update
                conn = get_db()
                new_history = history.copy()
                hist_user_msg = {"role": "user", "content": message}
                if file:
                    hist_user_msg["file"] = file
                new_history.append(hist_user_msg)
                new_history.append({"role": "model", "content": full_response})
                
                if is_new:
                    clean_title = message[:40] + ("..." if len(message) > 40 else "")
                    conn.execute("INSERT INTO chats (id, title, history, updated_at) VALUES (?, ?, ?, ?)",
                                 (chat_id, clean_title, json.dumps(new_history), datetime.datetime.now()))
                else:
                    conn.execute("UPDATE chats SET history = ?, updated_at = ? WHERE id = ?",
                                 (json.dumps(new_history), datetime.datetime.now(), chat_id))
                conn.commit()
                conn.close()
                        
                yield f"data: {json.dumps({'done': True})}\n\n"
            except Exception as e:
                yield f"data: {json.dumps({'error': str(e)})}\n\n"
                
        return Response(generate(), mimetype='text/event-stream')

    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/chats/<chat_id>', methods=['DELETE'])
def delete_chat(chat_id):
    conn = get_db()
    conn.execute("DELETE FROM chats WHERE id = ?", (chat_id,))
    conn.commit()
    conn.close()
    return jsonify({"success": True})

@app.route('/api/validate_key', methods=['POST'])
def validate_key():
    data = request.json
    api_key = data.get('api_key')
    if not api_key:
        return jsonify({"valid": False, "error": "Missing API Key"}), 400
    try:
        client = genai.Client(api_key=api_key)
        # Attempt to get model information, throws an error if API key is invalid
        client.models.get(model='gemini-2.5-flash')
        return jsonify({"valid": True})
    except Exception as e:
        return jsonify({"valid": False, "error": str(e)})

if __name__ == '__main__':
    app.run(debug=True, port=5000)
