
const N8N_WEBHOOK_URL = "https://viewable-tanesha-preparatively.ngrok-free.dev/webhook/nebula-onboarding-antigravity";
const EMAIL = "shilldas@nebula.in";

async function testLogin() {
    console.log(`Testing Login to: ${N8N_WEBHOOK_URL}`);
    try {
        const response = await fetch(N8N_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'login',
                email: EMAIL,
                timestamp: new Date().toISOString()
            })
        });

        console.log(`HTTP Status: ${response.status} ${response.statusText}`);
        const text = await response.text();
        console.log("Raw Response Body:");
        console.log(text);

        if (!response.ok) {
            console.error("❌ Request Failed");
        } else {
            console.log("✅ Request Success");
        }

    } catch (e) {
        console.error("❌ Network/Fetch Error:", e.message);
    }
}

testLogin();
