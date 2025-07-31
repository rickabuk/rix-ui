const fetch = require('node-fetch');

module.exports = function (app) {
  async function sendWebhookRequest(value) {
    const randomId = Date.now().toString() + Math.random().toString(36).substr(2, 5);
    const currentTime = new Date();
    const webhookUrl = 'https://webhook.botika.online/webhook/';

    const payload = {
      app: {
        id: "bawo5knvhib1703295668218",
        time: currentTime,
        data: {
          sender: { id: randomId },
          message: [
            {
              id: randomId,
              time: currentTime,
              type: "text",
              value: value
            }
          ]
        }
      }
    };

    const headers = {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer 1j133m-yhh4-k9r4eeg6o0krboe6-r3193ogp90-phf1h21r'
    };

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      const webhookResponse = await response.json();

      if (webhookResponse?.app?.data?.message) {
        const messages = webhookResponse.app.data.message;
        const responseMessages = messages.map(msg => msg.value);
        const combinedResponse = responseMessages
          .join('\n\n')
          .replace(/<br>|<BR>/gi, '\n')
          .replace(/```/g, '\n');

        return combinedResponse;
      } else {
        console.error('Webhook error:', webhookResponse?.error || 'Unknown response');
        return null;
      }
    } catch (error) {
      console.error('Fetch error:', error);
      return null;
    }
  }

  app.get('/ai/botika', async (req, res) => {
    try {
      const { text } = req.query;
      if (!text) {
        return res.status(400).json({ status: false, error: 'Text is required' });
      }

      const { result } = await sendWebhookRequest(text);

      res.status(200).json({
        status: true,
        result
      });
    } catch (error) {
      res.status(500).json({ status: false, error: error.message });
    }
  });
};