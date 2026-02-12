
const N8N_WEBHOOK_URL = "https://viewable-tanesha-preparatively.ngrok-free.dev/webhook/nebula-onboarding-antigravity";

async function verifyDynamicFlow() {
    console.log("TESTING DYNAMIC FLOW with Email Context");
    console.log("URL:", N8N_WEBHOOK_URL);

    const EMAIL = "shilldas@nebula.in";

    // 1. Test Welcome (Production)
    console.log("\n--- 1. Testing PRODUCTION Webhook ---");
    await testUrl(N8N_WEBHOOK_URL, EMAIL);

    // 2. Test Welcome (Test/Staging - verifying hypothesis)
    console.log("\n--- 2. Testing TEST Webhook (to see if changes are stuck in staging) ---");
    const testUrlAddress = N8N_WEBHOOK_URL.replace("/webhook/", "/webhook-test/");
    await testUrl(testUrlAddress, EMAIL);
}

async function testUrl(url, email) {
    console.log("Target:", url);
    const welcomeData = await callHelper(url, { action: 'welcome', role: 'Developer', email: email });

    if (welcomeData) {
        const raw = welcomeData.topics || welcomeData.list || welcomeData.data || welcomeData.output || welcomeData;
        let topics = [];
        if (Array.isArray(raw)) {
            topics = raw.map(item => item.topic_title || item.topic || item.name || item);
        }
        // Check for the specific change the user mentioned
        const hasNewTopic = topics.some(t => t.includes("888888"));
        console.log(`Contains '888888'? ${hasNewTopic ? "✅ YES" : "❌ NO"}`);
        if (topics.length > 0) console.log("First Topic:", topics[0]);
    } else {
        console.log("⚠️ No data returned.");
    }

}

async function callHelper(baseUrl, payload) {
    try {
        // Add cache buster
        const url = `${baseUrl}?t=${Date.now()}`;
        console.log(`[${payload.action}] Requesting: ${url}`);

        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });

        const text = await response.text();
        console.log(`\n[${payload.action}] HTTP Status: ${response.status}`);
        console.log(`[${payload.action}] RAW BODY START:\n${text}\n[${payload.action}] RAW BODY END`);

        if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);

        const data = text ? JSON.parse(text) : {};
        // Handle n8n array wrapping
        const result = Array.isArray(data) ? data[0] : data;
        return result.json || result;
    } catch (e) {
        console.error(`❌ Request Failed for ${payload.action}:`, e.message);
        return null;
    }
}

verifyDynamicFlow();
