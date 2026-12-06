// DASH-12: short how-to guides for owners. Each line is [English, Hindi] so a guide can't ship half-translated.
// Keep the wording in step with the dashboard's own labels (in quotes) when those change.
type T = [string, string];
export type Guide = { id: string; title: T; steps: T[] };

export const GUIDES: Guide[] = [
  { id: "start", title: ["List your business", "अपना व्यवसाय जोड़ें"], steps: [
    ["Tap “List your business”, sign in with your mobile number and fill in the name, category, destination, address and WhatsApp number.", "“अपना व्यवसाय जोड़ें” पर टैप करें, मोबाइल नंबर से साइन इन करें और नाम, श्रेणी, गंतव्य, पता और व्हाट्सऐप नंबर भरें।"],
    ["Our team checks every listing before it goes live. You'll see “Pending” on your dashboard until then.", "हमारी टीम हर लिस्टिंग को लाइव करने से पहले जाँचती है। तब तक आपके डैशबोर्ड पर “Pending” दिखेगा।"],
    ["Already listed by our team? Open your listing, tap “Claim this business” and sign in with the number shown on it. Once our team approves it, the listing appears in “My businesses”.", "हमारी टीम ने पहले से लिस्ट किया है? अपनी लिस्टिंग खोलें, “Claim this business” टैप करें और उस पर दिखे नंबर से साइन इन करें। हमारी टीम के मंज़ूर करने पर लिस्टिंग “My businesses” में दिखेगी।"],
    ["Under “Details”, add your business name and description in Hindi so travellers who switch the site to Hindi read them in their own language.", "“Details” में अपने व्यवसाय का नाम और विवरण हिंदी में जोड़ें, ताकि हिन्दी चुनने वाले यात्री उन्हें अपनी भाषा में पढ़ सकें।"],
    ["Once approved, open “Public page” to see your listing as travellers see it.", "मंज़ूरी के बाद “Public page” खोलकर देखें कि यात्रियों को आपकी लिस्टिंग कैसी दिखती है।"],
  ] },
  { id: "photos", title: ["Photos and videos", "फ़ोटो और वीडियो"], steps: [
    ["In “Photos”, upload JPG, PNG or WebP pictures up to 10 MB. Rooms, food, the view and the building all help.", "“Photos” में 10 MB तक की JPG, PNG या WebP फ़ोटो अपलोड करें। कमरे, खाना, नज़ारा और इमारत, सब मदद करते हैं।"],
    ["Tap “Make cover” on your best photo. It is the first thing travellers see.", "अपनी सबसे अच्छी फ़ोटो पर “Make cover” टैप करें। यात्री सबसे पहले यही देखते हैं।"],
    ["In “Videos”, upload a phone video up to 100 MB, or paste a YouTube or Instagram link. Uploaded videos take a few minutes to process.", "“Videos” में 100 MB तक का फ़ोन वीडियो अपलोड करें, या YouTube या Instagram लिंक डालें। अपलोड किए गए वीडियो तैयार होने में कुछ मिनट लगते हैं।"],
    ["Location data is removed from photos and videos automatically. How many you can add depends on your plan.", "फ़ोटो और वीडियो से लोकेशन की जानकारी अपने-आप हटा दी जाती है। आप कितनी जोड़ सकते हैं, यह आपके प्लान पर निर्भर है।"],
  ] },
  { id: "leads", title: ["Handle enquiries", "पूछताछ संभालें"], steps: [
    ["When a traveller taps “Enquire on WhatsApp”, the message comes to your WhatsApp and a copy appears in your “Lead inbox”.", "जब कोई यात्री “व्हाट्सऐप पर पूछें” टैप करता है, तो संदेश आपके व्हाट्सऐप पर आता है और उसकी कॉपी आपके “Lead inbox” में दिखती है।"],
    ["Reply on WhatsApp, then change the lead's status (Contacted, Booked, Lost…) so you know where each one stands.", "व्हाट्सऐप पर जवाब दें, फिर लीड का स्टेटस (Contacted, Booked, Lost…) बदलें ताकि पता रहे कि कौन-सी पूछताछ कहाँ है।"],
    ["Add a private note and a follow-up time. Leads to call today, and leads still “New” after two days, show under “Needs attention today”.", "निजी नोट और फ़ॉलो-अप का समय जोड़ें। आज जिन्हें कॉल करना है, और जो दो दिन बाद भी “New” हैं, वे “Needs attention today” में दिखते हैं।"],
  ] },
  { id: "reviews", title: ["Reviews", "रिव्यू"], steps: [
    ["Travellers who enquired are asked a few days later to review you. Most reviews appear straight away; ones with photos, or that look suspicious, are checked first.", "पूछताछ करने वाले यात्रियों से कुछ दिन बाद रिव्यू माँगा जाता है। ज़्यादातर रिव्यू तुरंत दिखते हैं; फ़ोटो वाले या संदिग्ध लगने वाले रिव्यू पहले जाँचे जाते हैं।"],
    ["Open “Reply to reviews” and answer every review, good or bad, politely. The next traveller reads your reply too.", "“Reply to reviews” खोलें और हर रिव्यू का, अच्छा हो या बुरा, विनम्रता से जवाब दें। अगला यात्री आपका जवाब भी पढ़ता है।"],
  ] },
  { id: "verification", title: ["Get the Verified badge", "सत्यापित बैज पाएँ"], steps: [
    ["In “Verification”, upload the documents listed for your category, as PDF or a clear photo.", "“Verification” में अपनी श्रेणी के लिए बताए गए दस्तावेज़ PDF या साफ़ फ़ोटो के रूप में अपलोड करें।"],
    ["Our team checks the documents and your location, then the “✓ YatraKhoj Verified” badge appears on your listing for a year.", "हमारी टीम दस्तावेज़ और आपकी लोकेशन जाँचती है, फिर आपकी लिस्टिंग पर एक साल के लिए “✓ यात्राखोज सत्यापित” बैज दिखता है।"],
    ["If a document is rejected, the reason is shown. Upload a new one in its place.", "अगर कोई दस्तावेज़ अस्वीकार होता है, तो कारण दिखाया जाता है। उसकी जगह नया दस्तावेज़ अपलोड करें।"],
  ] },
  { id: "plans", title: ["Plans and payments", "प्लान और भुगतान"], steps: [
    ["Listing is free. Paid plans add more photos and videos, better placement and advanced reports.", "लिस्टिंग मुफ़्त है। पेड प्लान में ज़्यादा फ़ोटो और वीडियो, बेहतर जगह और विस्तृत रिपोर्ट मिलती हैं।"],
    ["Open “Plan & billing”, choose a plan, add a coupon if you have one, and pay. GST invoices are in “Payment history”.", "“Plan & billing” खोलें, प्लान चुनें, कूपन हो तो डालें और भुगतान करें। GST इनवॉइस “Payment history” में हैं।"],
    ["Turn on “Auto-renewal” (card or UPI AutoPay) so your plan doesn't lapse. You are notified before each charge, and can switch it off any time.", "“Auto-renewal” (कार्ड या UPI AutoPay) चालू करें ताकि प्लान ख़त्म न हो। हर भुगतान से पहले आपको सूचना मिलती है, और आप इसे कभी भी बंद कर सकते हैं।"],
  ] },
  { id: "promote", title: ["Promote your listing", "अपनी लिस्टिंग का प्रचार करें"], steps: [
    ["Open “Promote” to make a ready-to-post image for WhatsApp Status, Instagram or Facebook from a template.", "“Promote” खोलें और टेम्पलेट से व्हाट्सऐप स्टेटस, Instagram या Facebook के लिए तैयार इमेज बनाएँ।"],
    ["Connect your accounts in “Social accounts” to post straight from YatraKhoj, or download the image and post it yourself.", "“Social accounts” में अपने अकाउंट जोड़ें ताकि सीधे यात्राखोज से पोस्ट हो सके, या इमेज डाउनलोड करके ख़ुद पोस्ट करें।"],
    ["Use “Campaign links” to see how many visits and enquiries each post brought in.", "“Campaign links” से देखें कि हर पोस्ट से कितने विज़िट और पूछताछ आईं।"],
  ] },
  { id: "performance", title: ["Read your numbers", "अपने आँकड़े समझें"], steps: [
    ["“Performance” shows how many travellers saw your listing, opened it, called, and enquired on WhatsApp.", "“Performance” दिखाता है कि कितने यात्रियों ने आपकी लिस्टिंग देखी, खोली, कॉल किया और व्हाट्सऐप पर पूछा।"],
    ["Compare periods to see what changed after new photos, a better price or a post.", "अलग-अलग समय की तुलना करें और देखें कि नई फ़ोटो, बेहतर दाम या किसी पोस्ट के बाद क्या बदला।"],
  ] },
  { id: "staff", title: ["Add staff", "स्टाफ़ जोड़ें"], steps: [
    ["In “Staff”, add a staff member's mobile number and tick what they may do: leads, photos or review replies.", "“Staff” में स्टाफ़ का मोबाइल नंबर जोड़ें और चुनें कि वे क्या कर सकते हैं: लीड, फ़ोटो या रिव्यू के जवाब।"],
    ["Staff sign in with their own number. They never see billing or the staff list.", "स्टाफ़ अपने नंबर से साइन इन करते हैं। उन्हें बिलिंग या स्टाफ़ सूची कभी नहीं दिखती।"],
  ] },
  { id: "notifications", title: ["Notifications", "सूचनाएँ"], steps: [
    ["Open “Notifications” from your account menu to choose what reaches you on WhatsApp and, on supported phones, as app alerts.", "अपने अकाउंट मेन्यू से “Notifications” खोलें और चुनें कि व्हाट्सऐप पर और, जहाँ संभव हो, ऐप अलर्ट के रूप में आपको क्या मिले।"],
    ["We don't send marketing messages at night, and you can turn any of them off at any time.", "हम रात में प्रचार वाले संदेश नहीं भेजते, और आप इनमें से किसी को भी कभी भी बंद कर सकते हैं।"],
  ] },
];
