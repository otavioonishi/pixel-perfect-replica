import requests

# Conectar ao Ollama
url = "http://localhost:8080/llama2.5-1.2B"

# Enviar uma mensagem
response = requests.post(url, json={"model": "llama2.5-1.2B", "messages": [{"role": "user", "content": "Como você está?"}]})
print(response.json())