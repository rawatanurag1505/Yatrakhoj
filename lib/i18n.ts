export type Lang = "en" | "hi";

// Hindi text, keyed by the English text. A missing key shows English, so nothing breaks while translations catch up.
const hi: Record<string, string> = {
  "Blog": "ब्लॉग", "From the blog": "ब्लॉग से", "Read more": "और पढ़ें", "View all articles": "सभी लेख देखें",
  "Plans & pricing": "प्लान और कीमत",
  "My account": "मेरा खाता", "Featured": "विशेष", "No photos yet": "अभी कोई फ़ोटो नहीं", "Representative photo": "प्रतीकात्मक फ़ोटो", "Filters": "फ़िल्टर", "View": "दृश्य", "Cards": "कार्ड", "List": "सूची", "Popular listings": "लोकप्रिय लिस्टिंग", "Nearby": "आस-पास", "Also serves": "इनकी भी सेवा",
  "How to reach": "कैसे पहुँचें", "Best time to visit": "घूमने का सबसे अच्छा समय", "Places to visit": "घूमने की जगहें", "Travel tips": "यात्रा सुझाव", "FAQs": "अक्सर पूछे जाने वाले प्रश्न", "Emergency information": "आपातकालीन जानकारी", "Weather": "मौसम", "Nearby destinations": "पास के गंतव्य", "Last updated": "अंतिम अपडेट", "On this page": "इस पेज पर", "Checked": "जाँचा गया", "Updated": "अपडेट", "Weather is unavailable right now. Check a local forecast before you travel.": "मौसम की जानकारी अभी उपलब्ध नहीं है। यात्रा से पहले स्थानीय पूर्वानुमान देखें।",
  "Opening hours": "खुलने का समय", "Travel dates": "यात्रा की तारीखें", "Arrive": "आगमन", "Leave": "प्रस्थान", "Shows which listings are closed on your dates.": "देखें कि आपकी तारीखों पर कौन-सी लिस्टिंग बंद है।", "Closed on your dates": "आपकी तारीखों पर बंद", "Closed for part of your dates": "आपकी कुछ तारीखों पर बंद", "Calls:": "कॉल का समय:", "Open now": "अभी खुला है", "Near me": "मेरे पास", "Distance": "दूरी", "Within": "के भीतर", "Show map": "नक्शा दिखाएँ", "Hide map": "नक्शा छिपाएँ", "Search this area": "इस क्षेत्र में खोजें", "listings have a map pin.": "लिस्टिंग का नक्शे पर पिन है।", "from you": "आपसे", "from the centre": "केंद्र से", "Location not shared. Pick a destination to sort from its centre.": "लोकेशन साझा नहीं हुई। केंद्र से क्रमबद्ध करने के लिए गंतव्य चुनें।", "Tap Near me, or pick a destination, to sort by distance.": "दूरी से क्रमबद्ध करने के लिए ‘मेरे पास’ दबाएँ या गंतव्य चुनें।",
  "Sort by": "क्रमबद्ध करें", "Category": "श्रेणी", "Destination": "गंतव्य", "Rating": "रेटिंग", "Max price": "अधिकतम कीमत", "Verified only": "केवल सत्यापित", "Facilities": "सुविधाएँ", "Apply": "लागू करें", "Applied filters": "लगाए गए फ़िल्टर", "Remove": "हटाएँ", "Clear all": "सब हटाएँ", "Did you mean": "क्या आपका मतलब था", "Remove the filters": "फ़िल्टर हटाएँ", "Popular searches": "लोकप्रिय खोजें", "Any": "कोई भी", "All": "सभी", "Relevance": "प्रासंगिकता", "Price: low to high": "कीमत: कम से ज़्यादा", "Price: high to low": "कीमत: ज़्यादा से कम", "Newest": "नवीनतम",
  "Top rated": "सबसे अच्छी रेटिंग", "Lowest price": "सबसे कम कीमत", "Highest price": "सबसे ज़्यादा कीमत", "Nearest": "सबसे नज़दीक",
  "Choose your room": "अपना कमरा चुनें", "usual rate": "सामान्य दर", "Yatra season": "यात्रा सीज़न", "Peak season": "पीक सीज़न", "Off season": "ऑफ़ सीज़न", "Festival": "त्योहार", "Popular tour packages": "लोकप्रिय टूर पैकेज", "Sample itinerary": "नमूना यात्रा कार्यक्रम", "What's included": "क्या शामिल है", "Not included": "क्या शामिल नहीं है", "Policies": "नीतियाँ", "Free cancellation": "मुफ़्त रद्दीकरण", "Room": "कमरा", "Package": "पैकेज", "Ask about it →": "इसके बारे में पूछें →", "Choose room": "कमरा चुनें", "per night": "प्रति रात", "Up to": "अधिकतम",
  "Travel with confidence": "भरोसे के साथ यात्रा", "Local knowledge. Better journeys.": "स्थानीय जानकारी, बेहतर यात्राएँ।", "Checked listings": "जाँची हुई लिस्टिंग", "Our team approves every business before it goes live.": "हर व्यवसाय लाइव होने से पहले हमारी टीम उसे जाँचती है।", "Connect directly": "सीधे जुड़ें", "Message the owner on WhatsApp or call, with no booking maze.": "मालिक को WhatsApp करें या कॉल करें, बिना किसी झंझट के।", "Traveller reviews": "यात्रियों की समीक्षाएँ", "Real ratings from people who enquired or stayed.": "पूछताछ करने या ठहरने वालों की असली रेटिंग।", "Made for Garhwal": "गढ़वाल के लिए बना", "Stays, taxis, treks and food around the yatra circuit.": "यात्रा मार्ग पर स्टे, टैक्सी, ट्रेक और खाना।", "Ideas for your next journey": "आपकी अगली यात्रा के विचार", "Himalayan travel guides": "हिमालय यात्रा गाइड", "View all guides": "सभी गाइड देखें",
  "Start exploring": "खोज शुरू करें", "What are you looking for?": "आप क्या खोज रहे हैं?",
  "About": "हमारे बारे में", "Contact": "संपर्क करें", "Stay": "ठहरें", "Taxi & Travel": "टैक्सी और यात्रा", "Treks & tours": "ट्रेक और टूर", "Explore": "खोजें", "Local stays, taxis, treks and guides across the Garhwal Himalayas": "गढ़वाल हिमालय में स्थानीय स्टे, टैक्सी, ट्रेक और गाइड", "Made for curious travellers · Built for local businesses": "जिज्ञासु यात्रियों के लिए · स्थानीय व्यवसायों के लिए",
  "My businesses": "मेरे व्यवसाय", "Sales": "सेल्स", "Admin": "एडमिन", "My enquiries": "मेरी पूछताछ", "My trips": "मेरी यात्राएँ", "Notifications": "सूचनाएँ", "Travel guides": "यात्रा गाइड", "Log out": "लॉग आउट",
  "We use cookies to count visits and searches, and Google Analytics and Microsoft Clarity to see how pages are used, including clicks and scrolling, so we can improve YatraKhoj and show businesses how travellers find them. Nothing about you is recorded unless you accept.": "हम विज़िट और खोज गिनने के लिए कुकी का, और पेज कैसे इस्तेमाल होते हैं (क्लिक और स्क्रॉल समेत) यह देखने के लिए Google Analytics और Microsoft Clarity का उपयोग करते हैं, ताकि यात्राखोज बेहतर बने और व्यवसायों को पता चले कि यात्री उन्हें कैसे खोजते हैं। आपके स्वीकार किए बिना आपके बारे में कुछ भी दर्ज नहीं होता।",
  "Accept": "स्वीकार करें", "Decline": "मना करें", "Analytics choice": "एनालिटिक्स की पसंद",
  "Help": "मदद", "Help for owners": "मालिकों के लिए मदद",
  "Review guidelines": "समीक्षा दिशानिर्देश", "Privacy policy": "गोपनीयता नीति", "Terms of use": "उपयोग की शर्तें", "Refund policy": "रिफंड नीति", "Sponsored content policy": "प्रायोजित सामग्री नीति",
  "Log out on every device": "सभी डिवाइस से लॉग आउट", "List your business": "अपना व्यवसाय जोड़ें", "Log in": "लॉग इन", "Sign up": "साइन अप", "Sign in": "साइन इन",
  "Local stays, taxis, treks and guides on the Garhwal yatra circuit. You talk to the people who run them, on WhatsApp, with no middleman.": "गढ़वाल यात्रा मार्ग पर स्थानीय ठहरने की जगहें, टैक्सी, ट्रेक और गाइड। आप सीधे व्हाट्सऐप पर उन्हीं से बात करते हैं जो इन्हें चलाते हैं, बीच में कोई नहीं।",
  "Destinations": "गंतव्य", "For businesses": "व्यवसायों के लिए", "Owner dashboard": "मालिक डैशबोर्ड",
  "Your yatra, sorted with the people who live there.": "आपकी यात्रा, वहीं रहने वाले लोगों के साथ तय।",
  "Homestays, taxis, trek operators and guides across the Garhwal circuit. Compare them, read real reviews, then message the owner on WhatsApp directly.": "पूरे गढ़वाल मार्ग पर होमस्टे, टैक्सी, ट्रेक ऑपरेटर और गाइड। तुलना करें, असली समीक्षाएँ पढ़ें, फिर मालिक को सीधे व्हाट्सऐप करें।",
  "listings": "लिस्टिंग", "destinations": "गंतव्य", "categories": "श्रेणियाँ", "Where are you headed?": "आप कहाँ जा रहे हैं?",
  "Each guide lists what's open there, from the last motorable road to the temple.": "हर गाइड में बताया गया है कि वहाँ क्या-क्या उपलब्ध है, आखिरी सड़क से मंदिर तक।",
  "Listings coming soon": "लिस्टिंग जल्द आ रही हैं", "Well rated": "अच्छी रेटिंग वाले", "Travellers keep coming back to these": "यात्री इनके पास बार-बार लौटते हैं",
  "See every listing": "सभी लिस्टिंग देखें", "No listings yet": "अभी कोई लिस्टिंग नहीं", "The first approved businesses will show up here.": "पहले स्वीकृत व्यवसाय यहाँ दिखेंगे।",
  "For homestays, taxis and guides": "होमस्टे, टैक्सी और गाइड के लिए", "Get enquiries straight to your WhatsApp.": "पूछताछ सीधे अपने व्हाट्सऐप पर पाएँ।",
  "List your business free. Add photos, prices and what you offer.": "अपना व्यवसाय मुफ़्त जोड़ें। फ़ोटो, दाम और अपनी सेवाएँ डालें।",
  "We check every listing before it goes live, so travellers trust it.": "हम हर लिस्टिंग को लाइव करने से पहले जाँचते हैं, ताकि यात्री भरोसा कर सकें।",
  "Travellers message you directly. No commission, no middleman.": "यात्री आपको सीधे संदेश भेजते हैं। कोई कमीशन नहीं, कोई बिचौलिया नहीं।",
  "Search": "खोजें", "Homestay in Chopta, taxi to Kedarnath, trek guide…": "चोपता में होमस्टे, केदारनाथ की टैक्सी, ट्रेक गाइड…",
  "Home": "होम", "Local businesses in": "स्थानीय व्यवसाय:", "Sorted by rating. Message any of them on WhatsApp to check dates and prices.": "रेटिंग के अनुसार क्रमबद्ध। तारीख़ और दाम जानने के लिए किसी को भी व्हाट्सऐप करें।", "Recommended listings first. Message any of them on WhatsApp to check dates and prices.": "अनुशंसित लिस्टिंग पहले। तारीख़ और दाम जानने के लिए किसी को भी व्हाट्सऐप करें।",
  "Sponsored": "प्रायोजित", "Recommended": "अनुशंसित", "Premium": "प्रीमियम", "New": "नया", "from": "शुरू",
  "✓ YatraKhoj Verified": "✓ यात्राखोज सत्यापित",
  "Your name": "आपका नाम", "Mobile": "मोबाइल", "10 digits": "10 अंक", "Enquire on WhatsApp": "व्हाट्सऐप पर पूछें", "Opening WhatsApp…": "व्हाट्सऐप खुल रहा है…",
  "Your message goes straight to the owner. We keep a copy so they can follow up.": "आपका संदेश सीधे मालिक को जाता है। हम एक प्रति रखते हैं ताकि वे आपसे संपर्क कर सकें।",
  "Something went wrong. Try again.": "कुछ गड़बड़ हुई। दोबारा कोशिश करें।",
  "Check-in": "चेक-इन", "Check-out": "चेक-आउट", "Guests": "मेहमान", "Pickup": "पिकअप", "Drop": "ड्रॉप", "Date": "तारीख़", "Passengers": "यात्री",
  "Start date": "शुरू की तारीख़", "Group size": "समूह का आकार", "Requirement": "ज़रूरत",
  "Search results": "खोज परिणाम", "Try fewer words, or browse a destination:": "कम शब्द आज़माएँ, या कोई गंतव्य देखें:",
};
export const tr = (lang: Lang, s: string) => (lang === "hi" && hi[s]) || s;
// Hindi name of a destination or category, English if none was entered (DEST-12)
export const nm = (lang: Lang, x: { name: string; nameHi?: string | null }) => (lang === "hi" && x.nameHi) || x.name;
// Hindi description of a business, English if the owner has not written one
export const ds = (lang: Lang, b: { description: string; descriptionHi?: string | null }) => (lang === "hi" && b.descriptionHi) || b.description;
export const ov = (lang: Lang, d: { overview: string; overviewHi?: string | null }) => (lang === "hi" && d.overviewHi) || d.overview;

// ENQ-14: the WhatsApp opening line and field names in Hindi
export const waHi = { hello: (n: string) => `नमस्ते ${n}, मैंने आपको यात्राखोज पर देखा।`, name: "नाम", ref: "संदर्भ" };
const key: Record<string, string> = { checkin: "चेक-इन", checkout: "चेक-आउट", guests: "मेहमान", pickup: "पिकअप", drop: "ड्रॉप", date: "तारीख़", passengers: "यात्री", groupSize: "समूह का आकार", requirement: "ज़रूरत", room: "कमरा", package: "पैकेज" };
export const waKey = (lang: Lang, k: string) => (lang === "hi" && key[k]) || k;
