const axios = require('axios');

module.exports = function (app) {
  async function Tiktok(url) {
    return new Promise(async (resolve, reject) => {
        try {
            const res = await axios({
                method: 'POST',
                url: 'https://tikwm.com/api/',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                    'Cookie': 'current_language=en',
                    'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Mobile Safari/537.36'
                },
                data: new URLSearchParams({ url, hd: 1 }).toString()
            });

            const data = res.data?.data;
            if (!data) return reject('Tidak dapat mengambil data dari TikTok.');

            const result = {
                title: data.title || '',
                author: data.author?.nickname || '',
                no_watermark: data.play || '',
                watermark: data.wmplay || '',
                music: data.music || '',
                type: data.images && data.images.length ? 'image' : 'video',
                images: data.images || []
            };
            resolve(result);

        } catch (error) {
            reject(error);
        }
    });
}

  app.get('/down/tiktok', async (req, res) => {
    try {
      const { link } = req.query;
      if (!link) {
        return res.status(400).json({ status: false, error: 'link is required' });
      }

      const { result } = await Tiktok(link);

      res.status(200).json({
        status: true,
        result
      });
    } catch (error) {
      res.status(500).json({ status: false, error: error.message });
    }
  });
};