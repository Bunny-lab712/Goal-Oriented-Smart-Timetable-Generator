from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import json
import PyPDF2
import io
import requests
from datetime import datetime, timedelta

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.post("/generate-schedule/")
async def generate_schedule(
    exam_date: str = Form(...),
    file: UploadFile = File(...)
):
    try:
        # 1. READ PDF
        file_bytes = await file.read()
        pdf_reader = PyPDF2.PdfReader(io.BytesIO(file_bytes))
        pdf_text = ""
        for page in pdf_reader.pages:
            pdf_text += page.extract_text() or ""

        if not pdf_text.strip():
            raise ValueError("PDF is empty or unreadable (scanned images are not supported).")

        # 2. THE ADVANCED PROMPT
        prompt = f"""
        You are an Academic Registrar. 
        Current Date: 2026-04-07. 
        Exam Start Date: {exam_date}.

        TASK:
        1. Scan the Syllabus Text provided.
        2. Identify every distinct Subject (e.g., Mathematics, Physics).
        3. Extract specific Chapters/Topics for each subject.
        4. Distribute these topics DAY-BY-DAY starting from tomorrow.
        5. Assign a 'deadline' (YYYY-MM-DD) for each topic - use INCREMENTAL DATES starting from tomorrow, skipping Sundays, not the exam date.
        6. Limit to 3-4 topics per day maximum.

        Return ONLY a JSON array. 
        Format: 
        [
          {{"subject": "Subject Name", "topic": "Chapter Name", "intensity": 1, "deadline": "YYYY-MM-DD"}},
          ...
        ]

        SYLLABUS TEXT:
        {pdf_text[:4000]}
        """

        # 3. CALL AI
        response = requests.post('https://text.pollinations.ai/', json={
            "messages": [{"role": "user", "content": prompt}]
        })
        
        ai_text = response.text.strip()
        clean_json = ai_text.replace("```json", "").replace("```", "").strip()
        
        # Ensure we only get the JSON part
        start = clean_json.find('[')
        end = clean_json.rfind(']') + 1
        if start == -1 or end == 0:
            raise ValueError("Unable to locate JSON array in AI response.")

        json_text = clean_json[start:end]

        try:
            schedule_data = json.loads(json_text)
        except json.JSONDecodeError:
            import re
            match = re.search(r'\[.*\]', clean_json, re.DOTALL)
            if match:
                schedule_data = json.loads(match.group())
            else:
                raise ValueError("AI response could not be parsed as valid JSON.")

        if not schedule_data:
            print("AI returned an empty schedule. Falling back to local extraction.")
            schedule_data = []
            text_lines = [line.strip() for line in pdf_text.splitlines() if line.strip()]
            candidates = []
            for line in text_lines:
                lower = line.lower()
                if any(keyword in lower for keyword in ["chapter", "unit", "topic", "section", "module"]):
                    candidates.append(line)
                if len(candidates) >= 12:
                    break
            if not candidates:
                candidates = text_lines[:6]

            exam_dt = None
            try:
                exam_dt = datetime.strptime(exam_date, "%Y-%m-%d")
            except Exception:
                exam_dt = datetime.today() + timedelta(days=7)

            schedule_day = datetime.today() + timedelta(days=1)
            while schedule_day.weekday() == 6:  # Skip Sundays
                schedule_day += timedelta(days=1)

            for topic in candidates:
                while schedule_day.weekday() == 6:
                    schedule_day += timedelta(days=1)
                schedule_data.append({
                    "subject": topic.split(':')[0].strip() or "General",
                    "topic": topic.strip(),
                    "intensity": 1,
                    "deadline": schedule_day.strftime("%Y-%m-%d")
                })
                schedule_day += timedelta(days=1)
                if len(schedule_data) >= 10:
                    break

        return {"status": "success", "schedule": schedule_data}

    except Exception as e:
        print(f"Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8001)

if __name__ == "__main__":
    import uvicorn
    # Set to Port 8001 as requested
    uvicorn.run(app, host="127.0.0.1", port=8001)