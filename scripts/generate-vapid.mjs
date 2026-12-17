// Erzeugt ein VAPID-Schlüsselpaar für Web-Push. Ausgabe in .env.local / Netlify eintragen.
import webpush from "web-push";

const keys = webpush.generateVAPIDKeys();
console.log("\nTrage diese Werte in .env.local (und bei Netlify) ein:\n");
console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${keys.privateKey}`);
console.log("VAPID_SUBJECT=mailto:deine@email.at\n");
