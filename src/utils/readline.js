import readline from "readline/promises"

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
})

export async function askQuestion(prompt) {
    try {
        return await rl.question(prompt)
    } catch (error) {
        if (rl.closed) {
            return null
        }
        throw error
    }
}

export default rl