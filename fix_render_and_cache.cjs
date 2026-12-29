const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log("======================================================");
console.log("⚡ রেন্ডার লোডিং এবং মোবাইল ক্যাশ ফিক্স শুরু হচ্ছে...");
console.log("======================================================");

const serverFile = path.join(__dirname, 'server.ts');
if (fs.existsSync(serverFile)) {
    let srv = fs.readFileSync(serverFile, 'utf8');

    // ১. ব্রাউজারকে ক্যাশ করা থেকে বিরত রাখার হেডার যুক্ত করা
    const noCacheMiddleware = `
// === BROWSER NO-CACHE DIRECTIVE ===
app.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
});
`;

    if (!srv.includes('BROWSER NO-CACHE DIRECTIVE')) {
        // app.use এর ঠিক নিচে ইনসার্ট করা
        srv = srv.replace(/(const app = express\(\);)/, `$1\n${noCacheMiddleware}`);
        fs.writeFileSync(serverFile, srv, 'utf8');
        console.log("✅ server.ts-এ নো-ক্যাশ হেডার সফলভাবে যুক্ত হয়েছে!");
    } else {
        console.log("ℹ️ নো-ক্যাশ হেডার পূর্বেই উপস্থিত আছে।");
    }
}

// ২. বিল্ড ভেরিফাই করা
console.log("\n📦 প্রজেক্ট বিল্ড করা হচ্ছে (npm run build)...");
try {
    execSync('npm run build', { stdio: 'inherit' });
    console.log("✅ বিল্ড ১০০% সফল হয়েছে!");
} catch (e) {
    console.error("❌ বিল্ড এরর হয়েছে!");
    process.exit(1);
}

// ৩. গিটহাবে ফ্রেশ পুশ করা যাতে রেন্ডার বাধ্য হয়ে নতুন করে রান করে
console.log("\n🚀 গিটহাবে ফ্রেশ আপডেট পুশ করা হচ্ছে...");
try {
    execSync('git add .', { stdio: 'inherit' });
    execSync('git commit -m "fix(render): disable aggressive browser cache and fix wake-up response"', { stdio: 'inherit' });
    execSync('git push origin main', { stdio: 'inherit' });
    
    const lastCommit = execSync('git rev-parse --short HEAD').toString().trim();
    console.log("\n======================================================");
    console.log(`🎉 পুশ সম্পন্ন! লেটেস্ট কমিট আইডি: [ ${lastCommit} ]`);
    console.log("======================================================");
} catch (err) {
    console.error("গিট পুশ এরর:", err.message);
}
