import { createAppKit } from '@reown/appkit'
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi'
import { base } from '@reown/appkit/networks'
import { getAccount, signTypedData, switchChain, watchAccount } from '@wagmi/core'
import { x402Client } from '@x402/core/client'
import { ExactEvmScheme } from '@x402/evm/exact/client'
import { wrapFetchWithPayment } from '@x402/fetch'
import { createPublicClient, http } from 'viem'

const PROJECT_ID = '4da1ecc02024dd4b60ed583f656cdb58'
const API = 'https://json-contract-tester-api.falcon-project-ai.workers.dev'
const CHAIN_ID = 8453
const TOKEN = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'
const RECIPIENT = '0x6acbaf0e41534b84c60b5b6a1b4de6ad27bf90ab'
const AMOUNT = '100000'
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const payload = {
  schema: { type: 'object', required: ['ok', 'result'], properties: { ok: { type: 'boolean' }, result: { type: 'string' } } },
  outputs: [
    { id: 'valid-sample', json: { ok: true, result: 'payment-test' } },
    { id: 'invalid-sample', json: { ok: 'yes', result: 'payment-test' } }
  ]
}
const publicClient = createPublicClient({ chain: base, transport: http('https://mainnet.base.org') })
const adapter = new WagmiAdapter({ projectId: PROJECT_ID, networks: [base] })
const appKit = createAppKit({
  adapters: [adapter], projectId: PROJECT_ID, networks: [base], defaultNetwork: base,
  metadata: { name: 'JSON Contract Tester API', description: 'One-time x402 Base USDC checkout', url: 'https://falconprojectai-arch.github.io', icons: ['https://falconprojectai-arch.github.io/favicon.ico'] },
  features: { analytics: false, email: false, socials: [] }, themeMode: 'dark',
  themeVariables: { '--w3m-accent': '#8b7cff', '--w3m-border-radius-master': '2px' }
})
const $ = id => document.getElementById(id)
let address = null
let chainId = null
let challengeChecked = false
let busy = false
const setStatus = (message, kind='') => { $('status').textContent = message; $('status').className = 'status' + (kind ? ' ' + kind : '') }
const short = value => value ? value.slice(0,8) + '…' + value.slice(-6) : 'Not connected'
const updateAccount = account => {
  address = account.status === 'connected' ? account.address ?? null : null
  chainId = account.chainId ?? null
  $('wallet').textContent = short(address)
  $('chain').textContent = !address ? 'Connect your wallet to continue' : chainId === CHAIN_ID ? 'Base Mainnet · Chain ID 8453' : 'Wrong network — switch to Base'
  $('dot').classList.toggle('on', Boolean(address))
  const isReceiverWallet = Boolean(address && address.toLowerCase() === RECIPIENT.toLowerCase())
  $('self-warning').classList.toggle('hidden', !isReceiverWallet)
  $('connect').textContent = address ? 'Wallet connected · Manage' : 'Connect wallet'
  if (isReceiverWallet && !busy) setStatus('This is the receiving wallet. Connect a different buyer wallet; self-payments are blocked.', 'bad')
  $('pay').disabled = busy || !address || !challengeChecked || isReceiverWallet
}
watchAccount(adapter.wagmiConfig, { onChange: updateAccount })
updateAccount(getAccount(adapter.wagmiConfig))
$('connect').addEventListener('click', () => appKit.open({ view: address ? 'Account' : 'Connect' }))

function decodeHeader(value) {
  if (!value) throw new Error('The server did not provide a PAYMENT-REQUIRED header.')
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4)
  const bytes = Uint8Array.from(atob(padded), c => c.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(bytes))
}
function assertTerms(challenge) {
  const accepted = challenge?.accepts?.find(x => x.scheme === 'exact' && x.network === 'eip155:8453')
  if (!accepted) throw new Error('No exact Base Mainnet payment option was advertised.')
  if (String(accepted.amount) !== AMOUNT) throw new Error('Safety stop: amount is not exactly 0.10 USDC.')
  if (accepted.asset?.toLowerCase() !== TOKEN.toLowerCase()) throw new Error('Safety stop: USDC contract does not match native Base USDC.')
  if (accepted.payTo?.toLowerCase() !== RECIPIENT.toLowerCase()) throw new Error('Safety stop: recipient does not match the independently verified address.')
  return accepted
}
$('preflight').addEventListener('click', async () => {
  if (busy) return
  busy = true
  challengeChecked = false
  $('pay').disabled = true
  $('preflight').disabled = true
  try {
    setStatus('Checking the live API challenge. This request cannot charge your wallet…')
    const response = await fetch(API + '/v1/validate-batch', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    })
    if (response.status !== 402) {
      const body = await response.text()
      throw new Error('Expected an unpaid HTTP 402 challenge; received HTTP ' + response.status + '. ' + body.slice(0,240))
    }
    const challenge = decodeHeader(response.headers.get('PAYMENT-REQUIRED'))
    const accepted = assertTerms(challenge)
    challengeChecked = true
    setStatus('Challenge verified: exactly 0.10 USDC, Base Mainnet, native USDC, and the pinned recipient. No signature or payment has happened. Connect your wallet, then press Pay.', 'good')
    const isReceiverWallet = Boolean(address && address.toLowerCase() === RECIPIENT.toLowerCase())
    $('pay').disabled = !address || isReceiverWallet
    if (isReceiverWallet) setStatus('Challenge verified, but this is the receiving wallet. Connect a different buyer wallet to continue. No signature or payment has occurred.', 'bad')
    $('receipt').classList.remove('hidden')
    $('receipt-data').textContent = JSON.stringify({ x402Version: challenge.x402Version, scheme: accepted.scheme, network: accepted.network, amount: accepted.amount, asset: accepted.asset, payTo: accepted.payTo }, null, 2)
    $('chain-proof').textContent = 'Preflight only — no funds moved.'
  } catch (error) {
    setStatus(error?.message || 'Challenge check failed.', 'bad')
  } finally {
    busy = false
    $('preflight').disabled = false
    $('pay').disabled = !address || !challengeChecked || address.toLowerCase() === RECIPIENT.toLowerCase()
  }
})

function makeSigner(accountAddress) {
  return {
    address: accountAddress,
    async signTypedData(data) {
      const domain = data.domain || {}
      const message = data.message || {}
      const correct = String(data.primaryType) === 'TransferWithAuthorization' &&
        String(domain.chainId) === String(CHAIN_ID) &&
        String(domain.verifyingContract || '').toLowerCase() === TOKEN.toLowerCase() &&
        String(message.from || '').toLowerCase() === accountAddress.toLowerCase() &&
        String(message.to || '').toLowerCase() === RECIPIENT.toLowerCase() &&
        String(message.value) === AMOUNT
      if (!correct) throw new Error('Safety stop: the requested wallet signature does not match the checked Base USDC payment terms.')
      return signTypedData(adapter.wagmiConfig, {
        account: accountAddress,
        domain,
        types: data.types,
        primaryType: data.primaryType,
        message
      })
    }
  }
}
function decodePaymentResponse(value) {
  if (!value) return null
  try {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4)
    const bytes = Uint8Array.from(atob(padded), c => c.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch { return { raw: value } }
}
function findHash(data) {
  if (!data || typeof data !== 'object') return null
  for (const key of ['transaction', 'transactionHash', 'txHash']) {
    const value = data[key]
    if (typeof value === 'string' && /^0x[a-fA-F0-9]{64}$/.test(value)) return value
  }
  for (const value of Object.values(data)) {
    if (value && typeof value === 'object') {
      const nested = findHash(value)
      if (nested) return nested
    }
  }
  return null
}
$('pay').addEventListener('click', async () => {
  if (busy || !address || !challengeChecked) return
  busy = true
  $('pay').disabled = true
  $('preflight').disabled = true
  try {
    if (chainId !== CHAIN_ID) {
      setStatus('Switching wallet to Base Mainnet…')
      await switchChain(adapter.wagmiConfig, { chainId: CHAIN_ID })
      const current = getAccount(adapter.wagmiConfig)
      updateAccount(current)
      if (current.chainId !== CHAIN_ID) throw new Error('Switch to Base in your wallet, then try again.')
    }
    const payer = getAccount(adapter.wagmiConfig).address
    if (!payer) throw new Error('Wallet disconnected. Connect again.')
    if (payer.toLowerCase() === RECIPIENT.toLowerCase()) throw new Error('Self-payment blocked. Connect a separate buyer wallet; the receiving wallet cannot purchase its own API service.')
    setStatus('Your wallet will now ask you to sign one EIP-3009 authorization for 0.10 USDC. Review the wallet prompt carefully; cancel if any detail differs.')
    const client = new x402Client()
    client.register('eip155:8453', new ExactEvmScheme(makeSigner(payer)))
    const paidFetch = wrapFetchWithPayment(fetch, client)
    const response = await paidFetch(API + '/v1/validate-batch', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    })
    const body = await response.json().catch(() => ({}))
    const settlement = decodePaymentResponse(response.headers.get('PAYMENT-RESPONSE'))
    if (!response.ok) throw new Error('API returned HTTP ' + response.status + ': ' + JSON.stringify(body).slice(0,500))
    const hash = findHash(settlement)
    if (!hash) {
      $('receipt').classList.remove('hidden')
      $('receipt-data').textContent = JSON.stringify({ apiStatus: response.status, result: body, paymentResponse: settlement }, null, 2)
      throw new Error('The API returned success but no transaction hash was present in PAYMENT-RESPONSE. Do not count this as a verified payment yet.')
    }
    setStatus('API accepted the paid request. Checking the transaction receipt and exact USDC Transfer event on Base…')
    $('receipt').classList.remove('hidden')
    $('receipt-data').textContent = JSON.stringify({ apiStatus: response.status, transaction: hash, result: body }, null, 2)
    const receipt = await publicClient.getTransactionReceipt({ hash })
    const transfer = receipt.logs.find(log => {
      if (log.address.toLowerCase() !== TOKEN.toLowerCase() || log.topics[0]?.toLowerCase() !== TRANSFER_TOPIC || log.topics.length < 3) return false
      const from = '0x' + log.topics[1].slice(-40)
      const to = '0x' + log.topics[2].slice(-40)
      return from.toLowerCase() === payer.toLowerCase() && to.toLowerCase() === RECIPIENT.toLowerCase() && BigInt(log.data) === BigInt(AMOUNT)
    })
    if (receipt.status !== 'success' || !transfer) throw new Error('Transaction was found, but the expected successful 0.10 USDC transfer from your wallet to the pinned recipient was not confirmed.')
    $('chain-proof').innerHTML = 'Verified on Base: successful receipt and exact 0.10 USDC Transfer event. <a target="_blank" rel="noopener noreferrer" style="color:#9fafff" href="https://basescan.org/tx/' + hash + '">View transaction on BaseScan ↗</a>'
    setStatus('Transaction receipt and exact 0.10 USDC transfer verified. The API returned the validation report; final order settlement status is confirmed by the server after at least 12 Base confirmations.', 'good')
  } catch (error) {
    setStatus(error?.shortMessage || error?.message || 'Payment was cancelled or could not be verified.', 'bad')
  } finally {
    busy = false
    $('preflight').disabled = false
    $('pay').disabled = !address || !challengeChecked
  }
})
