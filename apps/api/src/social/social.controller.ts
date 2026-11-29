import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  CreateModerationReportSchema,
  SendFriendRequestSchema,
  type BlockedUserEntry,
  type CreateModerationReportInput,
  type FriendEntry,
  type FriendRequestEntry,
  type FriendRequestStatus,
  type PaginatedResponse,
  type PlayerSearchResult,
  type PublicPlayerProfile,
  type SendFriendRequestInput,
  type SocialActivityEntry,
} from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { FriendsService } from './friends.service';
import { SocialProfilesService } from './social-profiles.service';

@Controller({
  path: 'social',
  version: '1',
})
@UseGuards(JwtAuthGuard)
export class SocialController {
  constructor(
    @Inject(FriendsService) private readonly friendsService: FriendsService,
    @Inject(SocialProfilesService) private readonly profilesService: SocialProfilesService,
  ) {}

  @Get('friends')
  listFriends(@CurrentUser() user: AuthenticatedRequestUser): Promise<FriendEntry[]> {
    return this.friendsService.listFriends(user.id);
  }

  @Get('friends/requests/incoming')
  listIncoming(@CurrentUser() user: AuthenticatedRequestUser): Promise<FriendRequestEntry[]> {
    return this.friendsService.listIncomingRequests(user.id);
  }

  @Get('friends/requests/outgoing')
  listOutgoing(@CurrentUser() user: AuthenticatedRequestUser): Promise<FriendRequestEntry[]> {
    return this.friendsService.listOutgoingRequests(user.id);
  }

  @Post('friends/requests')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  sendRequest(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(SendFriendRequestSchema)) body: SendFriendRequestInput,
  ): Promise<FriendRequestEntry> {
    return this.friendsService.sendFriendRequest(user.id, body);
  }

  @Post('friends/requests/:id/accept')
  @HttpCode(HttpStatus.OK)
  acceptRequest(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<FriendEntry> {
    return this.friendsService.acceptFriendRequest(user.id, id);
  }

  @Post('friends/requests/:id/decline')
  @HttpCode(HttpStatus.OK)
  declineRequest(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<{ status: FriendRequestStatus }> {
    return this.friendsService.declineFriendRequest(user.id, id);
  }

  @Delete('friends/requests/:id')
  cancelRequest(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<{ status: FriendRequestStatus }> {
    return this.friendsService.cancelFriendRequest(user.id, id);
  }

  @Delete('friends/:friendId')
  removeFriend(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('friendId') friendId: string,
  ): Promise<{ removed: boolean }> {
    return this.friendsService.removeFriend(user.id, friendId);
  }

  @Get('blocks')
  listBlocks(@CurrentUser() user: AuthenticatedRequestUser): Promise<BlockedUserEntry[]> {
    return this.friendsService.listBlockedUsers(user.id);
  }

  @Post('blocks/:userId')
  @HttpCode(HttpStatus.OK)
  blockUser(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('userId') targetUserId: string,
  ): Promise<{ blocked: boolean }> {
    return this.friendsService.blockUser(user.id, targetUserId);
  }

  @Delete('blocks/:userId')
  unblockUser(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('userId') targetUserId: string,
  ): Promise<{ unblocked: boolean }> {
    return this.friendsService.unblockUser(user.id, targetUserId);
  }

  @Get('users/search')
  searchPlayers(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Query('q') query = '',
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<{ items: PlayerSearchResult[]; total: number }> {
    return this.friendsService.searchPlayers(
      user.id,
      query,
      page ? Number(page) : 1,
      pageSize ? Number(pageSize) : 20,
    );
  }

  @Get('users/:username')
  getPublicProfile(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('username') username: string,
  ): Promise<PublicPlayerProfile> {
    return this.profilesService.getPublicProfile(user.id, username);
  }

  @Get('activity')
  getActivityFeed(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PaginatedResponse<SocialActivityEntry>> {
    return this.profilesService.getFriendsActivityFeed(user.id, {
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20,
    });
  }

  @Post('reports')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  reportUser(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(CreateModerationReportSchema)) body: CreateModerationReportInput,
  ): Promise<{ id: string; status: string }> {
    return this.profilesService.createModerationReport(user.id, body);
  }
}
