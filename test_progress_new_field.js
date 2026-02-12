
const N8N_WEBHOOK_URL = "https://viewable-tanesha-preparatively.ngrok-free.dev/webhook/nebula-onboarding-antigravity";
const EMAIL = "shilldas@nebula.in";

async function callN8n(payload) {
    try {
        const response = await fetch(N8N_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await response.json();
        return Array.isArray(data) ? data[0] : data;
    } catch (e) {
        console.error("Error:", e.message);
        return null;
    }
}

async function run() {
    console.log("1. Checking initial progress via 'login'...");
    const loginData = await callN8n({ action: 'login', email: EMAIL });

    // Check all possible fields
    const step = loginData.current_learning_step || loginData.current_step || loginData.current_topic_index || 0;

    console.log("   Login Response:", JSON.stringify(loginData));
    console.log(`   Detected Step: ${step}`);

    const nextStep = Number(step) + 1;
    console.log(`\n2. Updating progress to ${nextStep}...`);

    // We send 'topicIndex' as before, assuming backend maps it to 'current_learning_step'
    await callN8n({
        action: 'update_progress',
        email: EMAIL,
        topicIndex: nextStep,
        lastActive: new Date().toISOString()
    });
    console.log("   Update request sent.");

    console.log("\n3. Verifying persistence via 'login'...");
    // Artificial delay to allow DB write
    await new Promise(r => setTimeout(r, 2000));

    const verifyData = await callN8n({ action: 'login', email: EMAIL });
    const newStep = verifyData.current_learning_step || verifyData.current_step || verifyData.current_topic_index || 0;

    console.log("   Verify Response:", JSON.stringify(verifyData));
    console.log(`   New Step: ${newStep}`);

    if (Number(newStep) === nextStep) {
        console.log("\n✅ SUCCESS: Progress persisted.");
    } else {
        console.log("\n❌ REFUSED: Progress did not update.");
    }
}

run();
