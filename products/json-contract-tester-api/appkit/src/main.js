import { createAppKit } from '@reown/appkit'
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi'
import { base } from '@reown/appkit/networks'
import { getAccount, signMessage, switchChain, watchAccount } from '@wagmi/core'
import './style.css'

const PROJECT_ID = '4da1ecc02024dd4b60ed583f656cdb58'
const API_BASE = 'https://json-contract-tester-api.falcon-project-ai.workers.dev'
const CHAIN_ID = 8453

const wagmiAdapter = new WagmiAdapter({
  projectId: PROJECT_ID,
  networks: [base]
})

const appKit = createAppKit({
  adapters: [wagmiAdapter],
  projectId: PROJECT_ID,
  networks: [base],
  defaultNetwork: base,
  metadata: {
    name: 'JSON Contract Tester',
    description: 'Non-custodial receiving wallet ownership verification',
    url: 'https://falconprojectai-arch.github.io',
    icons: ['https://falconprojectai-arch.github.io/favicon.ico']
  },
  features: {
    analytics: false,
    email: false,
    socials: []
  },
  themeMode: 'dark',
  themeVariables: {
    '--w3m-accent': '#8b7cff',
    '--w3m-border-radius-master': '2px'
  }
})

const $ = id => document.getElementById(id)
const connectButton = $('connect-button')
const verifyButton = $('verify-button')
const statusBox = $('status')
let connectedAddress = null
let connectedChainId = null

function shortAddress(address) {
  return address ? address.slice(0, 7) + '…' + address.slice(-5) : 'Not connected'
}

function setStatus(message, kind = '') {
  statusBox.textContent = message
  statusBox.className = 'status' + (kind ? ' ' + kind : '')
}

function updateAccount(account) {
  connectedAddress = account.status === 'connected' ? account.address ?? null : null
  connectedChainId = account.chainId ?? null
  $('wallet-address').textContent = shortAddress(connectedAddress)
  $('wallet-network').textContent = !connectedAddress
    ? 'Connect a wallet to continue'
    : connectedChainId === CHAIN_ID ? 'Base · Chain ID 8453' : 'Wrong network — switch to Base'
  $('connection-dot').classList.toggle('connected', Boolean(connectedAddress))
  connectButton.textContent = connectedAddress ? 'Wallet connected' : 'Connect wallet ↗'
  verifyButton.disabled = !connectedAddress
  if (!connectedAddress) $('result').hidden = true
}

watchAccount(wagmiAdapter.wagmiConfig, { onChange: updateAccount })
updateAccount(getAccount(wagmiAdapter.wagmiConfig))

connectButton.addEventListener('click', () => {
  if (connectedAddress) {
    appKit.open({ view: 'Account' })
  } else {
    appKit.open({ view: 'Connect' })
  }
})

verifyButton.addEventListener('click', async () => {
  if (!connectedAddress) {
    setStatus('Connect your receiving wallet first.', 'error')
    return
  }

  verifyButton.disabled = true
  connectButton.disabled = true
  $('result').hidden = true

  try {
    if (connectedChainId !== CHAIN_ID) {
      setStatus('Switching your wallet to Base…')
      await switchChain(wagmiAdapter.wagmiConfig, { chainId: CHAIN_ID })
      const current = getAccount(wagmiAdapter.wagmiConfig)
      updateAccount(current)
      if (current.chainId !== CHAIN_ID) throw new Error('Please switch to Base and try again.')
    }

    setStatus('Requesting a secure, single-use verification message…')
    const challengeResponse = await fetch(API_BASE + '/v1/auth/challenge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: connectedAddress })
    })
    const challenge = await challengeResponse.json().catch(() => ({}))
    if (!challengeResponse.ok) {
      throw new Error(challenge.error || 'The verification server is not ready. No signature was requested.')
    }
    if (challenge.address?.toLowerCase() !== connectedAddress.toLowerCase() ||
        challenge.chainId !== CHAIN_ID ||
        challenge.paymentAuthorized !== false) {
      throw new Error('The server returned an unexpected challenge. Signing was stopped.')
    }

    setStatus('Check your wallet and approve the ownership message. No transaction is being sent.')
    const signature = await signMessage(wagmiAdapter.wagmiConfig, {
      account: connectedAddress,
      message: challenge.message
    })

    setStatus('Checking the signature with the verification server…')
    const verifyResponse = await fetch(API_BASE + '/v1/auth/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        address: connectedAddress,
        nonce: challenge.nonce,
        message: challenge.message,
        signature
      })
    })
    const verification = await verifyResponse.json().catch(() => ({}))
    if (!verifyResponse.ok || verification.verified !== true ||
        verification.paymentAuthorized !== false) {
      throw new Error(verification.error || 'Wallet ownership could not be verified.')
    }

    $('verified-address').textContent = verification.address
    $('result').hidden = false
    setStatus('Wallet ownership verified successfully. No payment or transaction was made.', 'success')
    document.querySelectorAll('.step-item').forEach(item => item.classList.add('complete'))
  } catch (error) {
    const message = error?.shortMessage || error?.message || 'Verification was cancelled.'
    setStatus(message, 'error')
  } finally {
    connectButton.disabled = false
    verifyButton.disabled = !connectedAddress
  }
})
