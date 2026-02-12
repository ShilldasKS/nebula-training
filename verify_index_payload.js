
const N8N_WEBHOOK_URL = "https://viewable-tanesha-preparatively.ngrok-free.dev/webhook/nebula-onboarding-antigravity";

// Mock apiService behavior
async function getTopicContent(topic, role, email, topicIndex) {
    const payload = {
        action: 'topic',
        topic,
        role,
        email,
        topic_index: topicIndex
    };

    console.log(`\nMocking getTopicContent call...`);
    console.log(`Payload being sent:`, JSON.stringify(payload, null, 2));

    try {
        const response = await fetch(N8N_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await response.json();
        console.log("Response received.");
        const content = data.output?.Content || data.output?.content || data.text || "No content";
        console.log("Content start:", content.substring(0, 50));
    } catch (e) {
        console.error("Error:", e.message);
    }
}

async function run() {
    // Simulate App.tsx call for index 1
    await getTopicContent("Leave Policy Overview", "Developer", "shilldas@nebula.in", 1);
}

run();
