# Kings AR

Steel fabrication and site AR. Jobs and drawings stay on the device and are never stored here.

The overlay shows what goes where. It is not for measuring or setting out. The issued drawing always governs.

## Loading a job

**Add files** on the home screen takes the model (IFC), the drawings (PDF or pictures) and the priced matrix together. The app sets the job up, files each drawing under its mark (from the sheet title, or from the mark in the file name), fills in the tender hours and puts the QR codes on. It finishes with a list of what was done and what is worth a look. Pressed inside a job, or with a newer issue of the same model, it updates that job and keeps its records. Drawings added this way replace only a sheet with the same number or name on the same mark. **Replace the whole drawing set** on the Progress tab takes every earlier sheet out.

**Scan a drawing** reads the QR code on a drawing or job card from inside the app. It uses jsQR (Apache License 2.0) in `jsqr.js`.
