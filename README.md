# NH Astra

A personal AI assistant that runs entirely on an Android phone (Termux + Node.js). Built and tested on a phone, no laptop.

## What it does

- **AI chat** powered by the Groq LLM API
- **Agent Mode**: plan a task, split it into steps and track progress
- **Installable web app** (PWA manifest + service worker)
- **Sample Register module** (below): a real-work tool built for a pharma QC sample register kept in Excel

## Sample Register module

Built for a register with 1,200+ entries that was slow to search and slow to fill by hand.

- **Smart search**: ignores spaces, underscores and hyphens (`tocarb 400 sr` finds `TOCARB_400 SR`), tolerates spelling mistakes (`dolapid` also finds `DELAPID`), and ranks the best match first
- **Understands spoken questions**: "t26 0615 uska brand name batao" returns only the asked field (brand, expiry, MFG or pack). The lookup is done in code on the real file, the LLM never invents numbers
- **Photo to entries**: photograph the printed register page, a vision model reads the rows, the app shows a preview, skips entries already in the file (matched on batch number and brand together) and appends the rest to the Excel file. A backup of the file is made before every write
- **Voice input and spoken answers**

## Tech stack

Node.js, Express, Groq API (chat and vision), ExcelJS and SheetJS for Excel, vanilla JavaScript front end. Runs on Android through Termux.

## Run it

```bash
git clone https://github.com/niteshjatav/nh-astra.git
cd nh-astra
npm install
echo "GROQ_API_KEY=your_key_here" > .env
node server.js
```

Open `http://localhost:3000`.

Optional settings in `.env`:

- `REGISTER_FILE`: full path of the register `.xlsx` that photo entries are written to
- `GROQ_VISION_MODEL`: Groq vision model name used to read photos

## Notes

API keys and the register data are not part of this repository (see `.gitignore`).

Built by Nitesh Jatav, learning in public.

## Screenshots

Demo data only (all brands and batch numbers are made up).

<p>
<img src="docs/screenshots/search-s-plus.jpg" width="32%"> <img src="docs/screenshots/typo-tolerant-search.jpg" width="32%"> <img src="docs/screenshots/voice-question.jpg" width="32%">
</p>

`s plus` lists names starting with S first, `zedopril tm` also shows near-spellings, and a spoken question gets a one-line answer.
