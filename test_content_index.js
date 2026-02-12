
const N8N_WEBHOOK_URL = "https://viewable-tanesha-preparatively.ngrok-free.dev/webhook/nebula-onboarding-antigravity";

async function fetchContent(payload, desc) {
    const fullPayload = {
        action: 'topic',
        role: 'Developer',
        email: 'shilldas@nebula.in',
        ...payload
    };

    console.log(`\nRequesting content with: ${desc} -> ${JSON.stringify(payload)}`);
    try {
        const response = await fetch(N8N_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(fullPayload)
        });

        const data = await response.json();
        let content = "Content not found.";
        if (data.output && typeof data.output === 'object') {
            content = data.output.Content || data.output.content || data.output.text || data.output.description;
        } else {
            content = data.text || data.content || data.description || data.output;
        }

        console.log("--- CONTENT SNIPPET ---");
        console.log(content.substring(0, 100).replace(/\n/g, ' '));
        console.log("-----------------------");
    } catch (e) {
        console.error("Error:", e.message);
    }
}

async function run() {
    // Test 1: By Index (Leave Policy is index 1)
    await fetchContent({ topic_index: 1 }, "Index 1 (Leave Policy)");

    // Test 2: By Index (Working Hours is index 0)
    await fetchContent({ topic_index: 0 }, "Index 0 (Working Hours)");

    // Test 3: By ID (Leave Policy ID from previous log)
    // ID: "e88c6c24-e30c-4e6b-86aa-3fe0849583cc"
    await fetchContent({ id: "e88c6c24-e30c-4e6b-86aa-3fe0849583cc" }, "ID (Leave Policy)");
}

run();
