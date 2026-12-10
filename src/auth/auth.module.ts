import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity.js';
import { AdminGuard } from './admin.guard.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { CustomerAuthController } from './customer-auth.controller.js';
import { CustomerAuthService } from './customer-auth.service.js';
import { CustomerGuard } from './customer.guard.js';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([User])],
  controllers: [AuthController, CustomerAuthController],
  providers: [AuthService, AdminGuard, CustomerAuthService, CustomerGuard],
  exports: [AuthService, AdminGuard, CustomerAuthService, CustomerGuard],
})
export class AuthModule {}
