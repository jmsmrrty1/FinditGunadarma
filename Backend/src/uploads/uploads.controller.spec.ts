import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { UploadsController } from './uploads.controller.js';
import { UploadsService } from './uploads.service.js';

describe('UploadsController', () => {
  let controller: UploadsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UploadsController],
      providers: [
        {
          provide: UploadsService,
          useValue: {
            saveImage: vi.fn(),
            getImage: vi.fn(),
            remove: vi.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<UploadsController>(UploadsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
