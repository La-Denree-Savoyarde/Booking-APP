const port = Number(process.env.PW_BASE_PORT || 5393)
if (!Number.isInteger(port) || port < 1024 || port > 65533) throw new Error('Invalid PW_BASE_PORT')
const origin = 'http://127.0.0.1:'
export const site = origin + port
export const panel = origin + (port + 1)
export const built = origin + (port + 2)
