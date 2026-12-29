-- Server-only credentials and connection settings for the optional external writer.
-- Run "node writer/setup.js" from the resource folder to generate the secret token.
Config.ExternalWriter = {
    Enabled = true,
    Url = 'http://127.0.0.1:30125',
    TimeoutMs = 8000
}

-- Keep this value server-side. Do not move it to shared_scripts.
Config.ExternalWriterToken = 'RUN_SETUP'
