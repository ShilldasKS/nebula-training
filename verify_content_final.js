
const N8N_WEBHOOK_URL = "https://viewable-tanesha-preparatively.ngrok-free.dev/webhook/nebula-onboarding-antigravity";
const EMAIL = "shilldas@nebula.in";

async function getContent(index, topicName) {
    try {
        const response = await fetch(N8N_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'topic',
                email: EMAIL,
                role: 'Developer',
                topic: topicName,
                topic_index: index
            })
        });
        const data = await response.json();
        const content = data.output?.Content || data.output?.content || data.text || data.content || "";
        return content.substring(0, 50).replace(/\n/g, " ");
    } catch (e) {
        return "Error: " + e.message;
    }
}

async function run() {
    console.log("Checking Content for different indices...");

    const content0 = await getContent(0, "Working Hours");
    console.log(`[Index 0]: ${content0}...`);

    const content1 = await getContent(1, "Leave Policy");
    console.log(`[Index 1]: ${content1}...`);

    if (content0 !== content1 && content0.length > 10 && content1.length > 10) {
        console.log("\n✅ SUCCESS: Content is different for different indices. Backend Fix Confirmed.");
    } else {
        console.log("\n❌ ISSUE: Content appears identical or empty. Backend might still be selecting wrong topic.");
    }
}

run();
