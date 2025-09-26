const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const PORT = 3000;

// Uploads klasörünü oluştur (yoksa)
const uploadsDir = './uploads';
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer konfigürasyonu
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        // Benzersiz dosya adı oluştur
        const uniqueId = crypto.randomUUID();
        const extension = path.extname(file.originalname);
        cb(null, `${uniqueId}${extension}`);
    }
});

// Dosya filtreleme (sadece resim dosyaları)
const fileFilter = (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
        return cb(null, true);
    } else {
        cb(new Error('Sadece resim dosyaları yükleyebilirsiniz! (JPEG, JPG, PNG, GIF, WebP)'));
    }
};

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 5 * 1024 * 1024 // 5MB limit
    },
    fileFilter: fileFilter
});

// CORS middleware
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
    next();
});

// JSON parsing
app.use(express.json());

// Statik dosya servisi
app.use('/uploads', express.static('uploads'));

// Ana endpoint
app.get('/', (req, res) => {
    res.json({
        message: 'Resim Yükleme API\'si',
        endpoints: {
            upload: 'POST /api/upload',
            getImage: 'GET /api/images/:filename',
            listImages: 'GET /api/images',
            deleteImage: 'DELETE /api/images/:filename'
        }
    });
});

// Tek resim yükleme
app.post('/api/upload', upload.single('image'), (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Resim dosyası yüklenmedi'
            });
        }

        const imageUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
        
        res.json({
            success: true,
            message: 'Resim başarıyla yüklendi',
            data: {
                filename: req.file.filename,
                originalName: req.file.originalname,
                size: req.file.size,
                mimetype: req.file.mimetype,
                url: imageUrl
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Resim yüklenirken hata oluştu',
            error: error.message
        });
    }
});

// Çoklu resim yükleme
app.post('/api/upload/multiple', upload.array('images', 10), (req, res) => {
    try {
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Resim dosyaları yüklenmedi'
            });
        }

        const uploadedFiles = req.files.map(file => ({
            filename: file.filename,
            originalName: file.originalname,
            size: file.size,
            mimetype: file.mimetype,
            url: `${req.protocol}://${req.get('host')}/uploads/${file.filename}`
        }));

        res.json({
            success: true,
            message: `${req.files.length} resim başarıyla yüklendi`,
            data: uploadedFiles
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Resimler yüklenirken hata oluştu',
            error: error.message
        });
    }
});

// Yüklenmiş resimleri listeleme
app.get('/api/images', (req, res) => {
    try {
        const files = fs.readdirSync(uploadsDir);
        const images = files.map(filename => ({
            filename,
            url: `${req.protocol}://${req.get('host')}/uploads/${filename}`
        }));

        res.json({
            success: true,
            data: images,
            count: images.length
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Resimler listelenirken hata oluştu',
            error: error.message
        });
    }
});

// Belirli bir resmi getirme
app.get('/api/images/:filename', (req, res) => {
    try {
        const filename = req.params.filename;
        const filepath = path.join(uploadsDir, filename);

        if (!fs.existsSync(filepath)) {
            return res.status(404).json({
                success: false,
                message: 'Resim bulunamadı'
            });
        }

        res.sendFile(path.resolve(filepath));
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Resim getirilirken hata oluştu',
            error: error.message
        });
    }
});

// Resim silme
app.delete('/api/images/:filename', (req, res) => {
    try {
        const filename = req.params.filename;
        const filepath = path.join(uploadsDir, filename);

        if (!fs.existsSync(filepath)) {
            return res.status(404).json({
                success: false,
                message: 'Silinecek resim bulunamadı'
            });
        }

        fs.unlinkSync(filepath);

        res.json({
            success: true,
            message: 'Resim başarıyla silindi',
            filename: filename
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Resim silinirken hata oluştu',
            error: error.message
        });
    }
});

// Error handling middleware
app.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                success: false,
                message: 'Dosya boyutu çok büyük (maksimum 5MB)'
            });
        }
        if (error.code === 'LIMIT_FILE_COUNT') {
            return res.status(400).json({
                success: false,
                message: 'Çok fazla dosya (maksimum 10 dosya)'
            });
        }
    }
    
    res.status(400).json({
        success: false,
        message: error.message
    });
});

app.listen(PORT, () => {
    console.log(`🚀 Resim yükleme API'si çalışıyor: http://localhost:${PORT}`);
    console.log(`📁 Uploads klasörü: ${path.resolve(uploadsDir)}`);
});

module.exports = app;