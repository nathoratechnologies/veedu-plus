import type { Lang } from './types';

// Parent-app strings. Malayalam first; English fallback.
export const strings = {
  hello: { ml: 'നമസ്കാരം', en: 'Hello' },
  imOk: { ml: 'ഞാൻ സുഖമാണ്', en: "I'm OK" },
  todaysCheckin: { ml: 'ഇന്നത്തെ ചെക്ക്-ഇൻ', en: "Today's check-in" },
  thanks: { ml: 'നന്ദി', en: 'Thank you' },
  medicine: { ml: 'മരുന്ന്', en: 'Medicine' },
  timeForMedicine: { ml: 'മരുന്ന് കഴിക്കാൻ സമയമായി', en: 'Time for your medicine' },
  taken: { ml: 'കഴിച്ചു', en: 'Taken' },
  snooze10: { ml: '10 മിനിറ്റ് കഴിഞ്ഞ്', en: 'In 10 minutes' },
  callFamily: { ml: 'മക്കളെ വിളിക്കുക', en: 'Call family' },
  sos: { ml: 'SOS · സഹായം', en: 'SOS · Help' },
  callingHelp: { ml: 'സഹായം വിളിക്കുന്നു', en: 'Calling for help' },
  cancel: { ml: 'റദ്ദാക്കുക', en: 'Cancel' },
  imSafe: { ml: 'ഞാൻ സുരക്ഷിതനാണ്', en: "I'm safe now" },
  offlineSms: { ml: 'ഇന്റർനെറ്റ് ഇല്ല. ചെക്ക്-ഇൻ SMS ആയി അയക്കും.', en: 'No internet. Check-in will go by SMS.' },
  retry: { ml: 'വീണ്ടും ശ്രമിക്കുക', en: 'Try again' },
} as const;

export type StringKey = keyof typeof strings;

export function t(key: StringKey, lang: Lang = 'ml'): string {
  return strings[key][lang] ?? strings[key].en;
}
