import { Module } from '@nestjs/common';
import { AppController } from './app.controller.mjs';
import { AppService } from './app.service.mjs';

export function createAppModule(options) {
  class RuntimeAppModule {}

  Module({
    controllers: [AppController],
    providers: [
      {
        provide: AppService,
        useFactory: () => new AppService(options),
      },
    ],
  })(RuntimeAppModule);

  return RuntimeAppModule;
}
