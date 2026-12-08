type RecoveryLocation = Pick<Location,'pathname'|'search'|'hash'>
export type RecoveryProof = {kind:'code';code:string}|{kind:'session';access_token:string;refresh_token:string}
export function isRecoveryLocation(url:RecoveryLocation){
  return /^\/reset-password\/?$/.test(url.pathname)||new URLSearchParams(url.hash.slice(1)).get('type')==='recovery'
}
// A normal signed-in session must never unlock this form without a recovery link.
export function recoveryProof(url:RecoveryLocation):RecoveryProof|undefined {
  if(!isRecoveryLocation(url))return
  const query=new URLSearchParams(url.search)
  const hash=new URLSearchParams(url.hash.slice(1))
  if(query.has('error')||hash.has('error'))return
  const code=query.get('code')
  if(/^\/reset-password\/?$/.test(url.pathname)&&code)return {kind:'code',code}
  const access_token=hash.get('access_token'),refresh_token=hash.get('refresh_token')
  if(hash.get('type')==='recovery'&&access_token&&refresh_token)return {kind:'session',access_token,refresh_token}
}
