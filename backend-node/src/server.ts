import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { buildRoutes } from './routes/index.ts';

const app = express();

const allowedOrigins = [
  'http://localhost:4200',
  'http://localhost:5001',
  'http://host.docker.internal:4200',
  'http://127.0.0.1:4200',
];

app.use((req, _res, next) => {
  console.log('=== REQUEST DEBUG ===');
  console.log('URL:', req.originalUrl);
  console.log('Method:', req.method);
  console.log('Headers:', req.headers);
  console.log('Origin:', (req.headers as any).origin || 'MISSING');
  next();
});

app.use(cors({
  origin: (origin, cb) => cb(null, !origin || allowedOrigins.includes(origin)),
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin'],
  credentials: true,
}));

app.use(express.json());
app.use(cookieParser());

// Routes
app.use(buildRoutes());

app.get('/', (_req, res) => {
  res.send('Backend Node funziona!');
});

const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`Node backend listening on ${port}`));

