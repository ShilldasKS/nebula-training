
const N8N_WEBHOOK_URL = "https://viewable-tanesha-preparatively.ngrok-free.dev/webhook/nebula-onboarding-antigravity";

async function fetchContent(topic) {
    const payload = {
        action: 'topic',
        topic: topic,
        role: 'Developer',
        email: 'shilldas@nebula.in'
    };

    console.log(`\nRequesting content for: "${topic}"`);
    try {
        const response = await fetch(N8N_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await response.json();
        // Mimic apiService logic
        let content = "Content not found.";
        if (data.output && typeof data.output === 'object') {
            content = data.output.Content || data.output.content || data.output.text || data.output.description;
        } else {
            content = data.text || data.content || data.description || data.output;
        }

        console.log("--- CONTENT START ---");
        console.log(content);
        console.log("--- CONTENT END ---");
    } catch (e) {
        console.error("Error:", e.message);
    }
}

async function run() {
    await fetchContent("Leave Policy Overview");
    await fetchContent("Working Hours and Hybrid Model");
}

run();
