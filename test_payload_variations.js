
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
        let title = "Unknown Title";

        // Extract title if available
        if (data.output && data.output.Topic) title = data.output.Topic;
        else if (data.Topic) title = data.Topic;
        else if (data.title) title = data.title;
        else if (data.topic_title) title = data.topic_title;

        // Extract content
        if (data.output && typeof data.output === 'object') {
            content = data.output.Content || data.output.content || data.output.text || data.output.description;
        } else {
            content = data.text || data.content || data.description || data.output;
        }

        console.log(`Title Returned: "${title}"`);
        console.log("--- CONTENT SNIPPET ---");
        console.log(content ? content.substring(0, 100).replace(/\n/g, ' ') : "NULL");
        console.log("-----------------------");
    } catch (e) {
        console.error("Error:", e.message);
    }
}

async function run() {
    // 1. Current method
    await fetchContent({ topic: "Salary and Benefits" }, "current: topic='Salary and Benefits'");

    // 2. Try topic_title
    await fetchContent({ topic_title: "Salary and Benefits" }, "try: topic_title='Salary and Benefits'");

    // 3. Try name
    await fetchContent({ name: "Salary and Benefits" }, "try: name='Salary and Benefits'");

    // 4. Try exact match from welcome response
    // In welcome response, "Salary and Benefits" had index 2, ID "2e688133-abe8-45c0-bcc3-af7fe037970d"
    await fetchContent({ topic: "Salary and Benefits", topic_index: 2 }, "topic + index");
}

run();
