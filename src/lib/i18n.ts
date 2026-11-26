const hi: Record<string, string> = {
  'Search games': 'गेम खोजें', 'Get App': 'ऐप लें', Home: 'होम', Lobby: 'लॉबी', Live: 'लाइव', History: 'इतिहास', Profile: 'प्रोफ़ाइल', Logout: 'लॉगआउट',
  'Play now': 'अभी खेलें', 'Game Lobby': 'गेम लॉबी', 'Live Games': 'लाइव गेम्स', 'Game History': 'गेम इतिहास', 'My Profile': 'मेरी प्रोफ़ाइल', Notifications: 'सूचनाएँ', Support: 'सहायता',
  Login: 'लॉगिन', 'Sign up': 'साइन अप', Instructions: 'निर्देश', Rules: 'नियम', 'Previous results': 'पिछले परिणाम', Round: 'राउंड', 'Time left': 'बचा समय', 'Free guess': 'मुफ़्त अनुमान',
  'Picks closed': 'अनुमान बंद', 'Result coming…': 'परिणाम आ रहा है…', 'Tutorial / Demo': 'ट्यूटोरियल / डेमो', 'No games found.': 'कोई गेम नहीं मिला।', All: 'सभी', Points: 'पॉइंट्स', 'Change password': 'पासवर्ड बदलें', Send: 'भेजें', 'Admin Panel': 'एडमिन पैनल',
};
export const translate = (lang: string, s: string) => (lang === 'hi' ? hi[s] ?? s : s);
