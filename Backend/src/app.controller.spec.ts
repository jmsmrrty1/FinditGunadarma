import { ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { vi } from 'vitest';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

describe('AppController', () => {
  let appController: AppController;
  const mockDataSource = {
    query: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        { provide: DataSource, useValue: mockDataSource },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  describe('health', () => {
    it('harus mengembalikan status ok saat DB merespons', async () => {
      mockDataSource.query.mockResolvedValueOnce([{ '?column?': 1 }]);
      const res = await appController.health();
      expect(res.status).toBe('ok');
      expect(res.database).toBe('up');
    });

    it('harus melempar 503 tanpa membocorkan detail DB saat query gagal', async () => {
      mockDataSource.query.mockRejectedValueOnce(new Error('secret pg://user:pass@host'));
      await expect(appController.health()).rejects.toThrow(ServiceUnavailableException);
    });
  });
});
