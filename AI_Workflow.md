WORKFLOW

Step 1 – Patient uploads medical reports
The patient or doctor uploads medical documents 
Accept PDFs, images, scanned reports and supported document formats.
Check file type, size and validity.
Next.js Server Actions + Cloudinary API 


Step 2 – File validation and classification
The system checks the file and identifies the type of medical report.
Check for corrupted or unsupported files.
Route it to the appropriate extraction process.
TypeScript validation + MIME checking 


Step 3 – AI extracts medical information
The extraction system converts the uploaded report into structured medical information.
Use LlamaParse for suitable PDFs and complex document layouts.
Use Gemini multimodal capabilities where the input format is supported.


Step 4 – Store extracted health data
The extracted information is organised and stored in the patient's medical history.
Save test values, findings, report dates and source references in the database.
Store original files in private, access-controlled storage.
Keep extracted information separate from AI predictions and doctor-confirmed diagnoses.
SQLite + Drizzle ORM + Cloudinary 
Step 5 – Retrieve previous patient history
The system checks earlier reports and medical history before generating an analysis.
Retrieve relevant previous test results where available and authorised.
Identify changes and trends over time.
Include relevant historical information in the AI request.
SQLite + Drizzle ORM
RAG 

Step 6 – AI and ML analyse the information
The system performs speciality-specific analysis based on the type of report.
The system should use separate ML models for different medical tasks, rather than one model for all diseases.
If a suitable validated ML model is not available,it should organise the report and provide cautious AI-assisted interpretation without pretending that an ML prediction was performed.



Step 7 – Identify abnormalities and possible risks
The system combines extracted values, ML findings and patient history to identify possible concerns.
Check values against appropriate reference ranges.
Identify abnormal or changing results.
Identify possible risk indicators.
Highlight missing information and uncertainty.
Apply relevant clinical rules and guidelines.
An abnormal value alone must not be treated as proof of a disease.


Step 8 – Generate doctor-oriented AI analysis
The LLM prepares a structured medical analysis that is useful for a doctor.
The AI receives:
Current report information.
Previous patient history.
Extracted test results.
Relevant ML outputs.
Applicable clinical guidelines and rules.
It generates:
Summary of the report.
Normal and abnormal findings.
Comparison with previous reports.
Possible medical explanations.
Relevant risk indicators.
Suggested next steps for doctor consideration.
Clear warnings and uncertainty.
The output should be detailed and based on the available evidence, not generic advice.


Step 9 – Response validation and safety checks
The system checks the AI response before showing it.
Check whether the output follows the required structure.
Verify that extracted values match the source report.
Check for unsupported medical claims.
Ensure uncertainty and limitations are displayed.
Prevent AI from issuing a confirmed diagnosis or prescription.
Attach source references wherever possible.


Step 10 – Doctor reviews the analysis (Keep it for last)
The doctor sees the AI analysis in the doctor dashboard.
Display findings, possible risks and historical comparisons.
Clearly label AI-generated suggestions.
Allow the doctor to approve, reject or edit suggestions.
Require doctor review before important clinical changes.


Step 11 – Update patient profile
Approved information is added to the patient's profile.
How it works:
Update the investigation timeline.
Attach newly approved findings.
Save doctor-reviewed observations.
Maintain the original report and AI analysis for traceability.
Do not automatically convert an AI prediction into a confirmed diagnosis.


Step 12 – Diagnostic pathway and follow-up 
What happens: helps track the patient's next steps.
How it works:
Display suggested investigations for doctor consideration.
Track pending and completed tests.
Update the diagnostic pathway after doctor approval.
Create follow-up reminders and review tasks.
Maintain the patient's investigation history.


Step 13 – Monitoring and improvement
The system monitors its AI services and ML performance.
Track token usage and API limits.
Track response time and failures.
Keep backup ready for uninterrupted working where API switches as soon as individual API endpoints are exhausted
Evaluate extraction accuracy and ML performance separately.
Monitor incorrect predictions and performance changes.
