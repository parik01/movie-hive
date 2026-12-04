// Plot summaries are separate from encyclopedic introductions and credits.
export function cleanPlot(value:unknown):string {
  const raw=String(value||'').replace(/\[spoiler[^\]]*\][\s\S]*?\[\/spoiler\]/gi,'').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|amp|quot|apos|lt|gt);/g,x=>({'&nbsp;':' ','&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>'}[x]??' ')).replace(/\s+/g,' ').trim()
  if(!raw)return ''
  const intro=/^(?:.{0,160}?[—–-]\s*)?(?:(?:[а-яё-]+\s+){0,5}(?:фильм|мультфильм|сериал|аниме|кинокартина|телесериал|анимационный фильм)\s+(?:\d{4}\s+года|режисс[её]ра|снят[а-яё]*|создан[а-яё]*|производства|вышедш[а-яё]*)|.{0,120}\bis an?\s+(?:\d{4}\s+)?(?:[a-z-]+\s+){0,5}(?:film|series|short)\s+(?:directed|created|produced|released))/iu
  const editorial=/(?:режисс[её]ром\s+|режисс[её]ра\s+|режисс[её]р\s*[:—]|премьера\s+(?:состоялась|прошла)|вышел\s+в\s+прокат|снят[а-яё]*\s+в\s+\d{4}|\bdirected by\b|\breleased on\b|\bpremiered at\b)/iu
  // A Wikipedia lead is metadata, even if a later sentence mentions a plot.
  // Do not strip arbitrary sentences from an otherwise legitimate synopsis.
  if(intro.test(raw)||(/^(?:«[^»]+»|.{0,100}?\s[—–]\s)/u.test(raw)&&editorial.test(raw.slice(0,300))))return ''
  if(raw.length<25&&editorial.test(raw))return ''
  return raw
}
export function isRussianPlot(value:unknown){const plot=cleanPlot(value);return /[А-Яа-яЁё]/.test(plot)}
export function choosePlot(...values:unknown[]){
  const plots=values.map(cleanPlot).filter(Boolean)
  return plots.find(isRussianPlot)??plots[0]??''
}
