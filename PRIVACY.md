# Privacy boundary — what may reach the AI model

The Gemini key is on the free (unpaid) tier. Google's terms for that tier say not to submit
sensitive, confidential or personal information, and that prompts and responses may be used to
improve their products and may be human-reviewed.
Source: https://ai.google.dev/gemini-api/terms/

So this project enforces the boundary in code, not in convention:

**Never sent to the model**
- A student's name, parent name, parent phone, email or national ID.
- Per-student grades, attendance rows, fees, balances or payment records.
- Faces, voices, or any uploaded file that has not been checked.
- Anything identifying a minor, in any form.

**Allowed**
- Public curriculum content.
- The owner's own teaching material.
- Synthetic examples.
- Aggregated counts with no student-level identifiers (for example "12 students, 8 present").

**Where it is enforced**
- `assertModelSafe()` in `src/server.js` runs inside `model()` — the single function every AI
  call goes through — and refuses any prompt containing a phone number, an email address or a
  14-digit national ID. A refused job fails with a clear Arabic message instead of sending.
- Attendance, grades, fees and balances are computed in application code. They are never asked
  of the model.
- The app side refuses the same patterns before a task is submitted.
