import {describe,expect,it} from 'vitest'
import {isRecoveryLocation,recoveryProof} from './password-recovery'
const route=(pathname:string,search='',hash='')=>({pathname,search,hash})
describe('password recovery routing',()=>{
 it('recognizes the dedicated PKCE callback',()=>{
   expect(recoveryProof(route('/reset-password','?code=test'))).toEqual({kind:'code',code:'test'})
   expect(recoveryProof(route('/profile','?code=test'))).toBeUndefined()
 })
 it('recognizes a dashboard recovery link returning to the root',()=>{
   const url=route('/','','#type=recovery&access_token=a&refresh_token=b')
   expect(isRecoveryLocation(url)).toBe(true)
   expect(recoveryProof(url)).toEqual({kind:'session',access_token:'a',refresh_token:'b'})
 })
 it('rejects missing proof, normal sign-in and expired links',()=>{
   expect(recoveryProof(route('/reset-password'))).toBeUndefined()
   expect(recoveryProof(route('/reset-password','','#type=signup&access_token=a&refresh_token=b'))).toBeUndefined()
   expect(recoveryProof(route('/reset-password','?error=access_denied&code=test'))).toBeUndefined()
 })
})
