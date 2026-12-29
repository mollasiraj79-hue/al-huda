const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log("=========================================================");
console.log("🎯 পাসওয়ার্ড পেজকে 'সিঙ্গেল ফেস' (Single Face) করা হচ্ছে...");
console.log("=========================================================");

// ১. ফ্রেশ স্টেটে নেওয়া
try {
    execSync('git reset --hard HEAD', { stdio: 'ignore' });
} catch (e) {}

// ২. টার্গেট ফাইলগুলো স্ক্যান করা
const targetFiles = [
    path.join(__dirname, 'src', 'components', 'ChatGateAndRoom.tsx'),
    path.join(__dirname, 'src', 'components', 'PublicHomeView.tsx')
];

let modified = false;

targetFiles.forEach(filePath => {
    if (!fs.existsSync(filePath)) return;
    let code = fs.readFileSync(filePath, 'utf8');

    // ফাইলে পাসওয়ার্ড ইনপুট আছে কিনা চেক
    if (code.includes('type="password"') || code.includes("type='password'")) {
        console.log(`🔍 ফাইল শনাক্ত হয়েছে: ${path.basename(filePath)}`);

        // ১. পাসওয়ার্ড ইনপুট এবং তার অ্যাসোসিয়েটেড ফর্ম/বাটন খুঁজে বের করা
        const inputMatch = code.match(/<input[^>]*type=["']password["'][^>]*>/);
        if (inputMatch) {
            console.log("🔑 পাসওয়ার্ড ইনপুট এলিমেন্ট পাওয়া গেছে!");

            // গেট/লিস্ট কন্টেইনারের অতিরিক্ত টেক্সট, তালিকা ও স্ক্রোলিং সরিয়ে কম্প্যাক্ট কার্ডে রূপান্তর
            // অতিরিক্ত লিস্ট ও নির্দেশিকা ব্লক সরানো
            code = code.replace(/<ul[\s\S]*?<\/ul>/gi, '');
            code = code.replace(/<ol[\s\S]*?<\/ol>/gi, '');
            
            // স্ক্রোলবার ও ফিক্সড হাইট সম্পূর্ণ সরানো
            code = code.replace(/overflow-y-(auto|scroll)/g, 'overflow-visible');
            code = code.replace(/max-h-\[[^\]]+\]/g, 'max-h-none');
            code = code.replace(/min-h-screen/g, 'min-h-[85vh] flex items-center justify-center');
            
            // কার্ডের ভেতরে থাকা অপ্রয়োজনীয় লম্বা ডেসক্রিপশন প্যারাগ্রাফ ছোট করা
            code = code.replace(/<p className="[^"]*text-slate-400[^"]*">[\s\S]*?<\/p>/g, (m) => {
                if (m.length > 120) {
                    return '<p className="text-sm text-slate-400 mt-1">সুরক্ষিত চ্যাটে প্রবেশ করতে পাসওয়ার্ড দিন</p>';
                }
                return m;
            });

            // কন্টেইনারকে ফোকাসড সিঙ্গেল ফেস মডেলে র‍্যাপ করা
            code = code.replace(/className="([^"]*max-w-[^"]*)"/g, 'className="w-full max-w-sm mx-auto shadow-2xl p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center"');

            fs.writeFileSync(filePath, code, 'utf8');
            console.log(`✨ ${path.basename(filePath)} সফলভাবে সিঙ্গেল-ফেসে রূপান্তর করা হয়েছে!`);
            modified = true;
        }
    }
});

if (!modified) {
    console.error("❌ পাসওয়ার্ড ইনপুট শনাক্ত করা যায়নি।");
    process.exit(1);
}

// ৩. বিল্ড ভেরিফাই করা
console.log("\n📦 [৩/৪] প্রজেক্ট বিল্ড করা হচ্ছে...");
try {
    execSync('npm run build', { stdio: 'inherit' });
    console.log("✅ বিল্ড ১০০% সফল হয়েছে!");
} catch (err) {
    console.error("❌ বিল্ডে ত্রুটি হয়েছে, পরিবর্তন বাতিল করা হলো।");
    execSync('git reset --hard HEAD', { stdio: 'ignore' });
    process.exit(1);
}

// ৪. গিটহাবে পুশ করা
console.log("\n🚀 [৪/৪] গিটহাবে পুশ করা হচ্ছে...");
try {
    execSync('git add .', { stdio: 'inherit' });
    execSync('git commit -m "ui: convert admin password view into compact single-face card without scrolling"', { stdio: 'inherit' });
    execSync('git push origin main', { stdio: 'inherit' });
    console.log("\n=========================================================");
    console.log("🎉 আলহামদুলিল্লাহ! পাসওয়ার্ড স্ক্রিন সিঙ্গেল-ফেস হয়ে গেছে।");
    console.log("Render.com এ ২ মিনিট পর লাইভ হয়ে যাবে।");
    console.log("=========================================================\n");
} catch (gitErr) {
    console.error("❌ গিট পুশ ত্রুটি:", gitErr.message);
}
