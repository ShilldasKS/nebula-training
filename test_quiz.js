
const N8N_WEBHOOK_URL = "https://viewable-tanesha-preparatively.ngrok-free.dev/webhook/nebula-onboarding-antigravity";
const EMAIL = "shilldas@nebula.in";

async function callN8n(payload) {
    console.log(`\nRequesting '${payload.action}'...`);
    try {
        const response = await fetch(N8N_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const text = await response.text();
        console.log("Raw Response:");
        console.log(text.substring(0, 500)); // Log first 500 chars

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        try {
            const data = JSON.parse(text);
            return Array.isArray(data) ? data[0] : data;
        } catch (e) {
            console.error("JSON Parse Error:", e.message);
            return null;
        }
    } catch (e) {
        console.error("Request Error:", e.message);
        return null;
    }
}

async function run() {
    // 1. Test Quiz Generation
    const data = await callN8n({
        action: 'quiz',
        role: 'Developer',
        topics: ["Topic A", "Topic B", "Topic C"],
        email: EMAIL
    });

    if (data) {
        console.log("\nParsed Data Structure:");
        console.log(JSON.stringify(data, null, 2));

        const questions = data.questions || data.quiz || data.data || data.output || data;
        if (Array.isArray(questions) && questions.length > 0) {
            console.log(`\n✅ SUCCESS: Received ${questions.length} questions.`);
        } else {
            console.log("\n❌ REFUSED: No valid questions array found.");
        }
    } else {
        console.log("\n❌ FAILED: No data received.");
    }
}

run();
