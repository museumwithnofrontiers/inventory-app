<?php

namespace App\Filament\Resources\PartnerResource\RelationManagers;

use App\Filament\Concerns\AuthorizesRelationMutations;
use App\Filament\Support\MarkdownState;
use App\Models\AvailableImage;
use App\Models\PartnerLogo;
use Filament\Actions\Action;
use Filament\Actions\DeleteAction;
use Filament\Actions\EditAction;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Notifications\Notification;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Tables\Columns\ImageColumn;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;

/**
 * A partner's logos (PartnerLogo, in the attached image registry). The panel
 * shows the original, as for the partner's images. A logo is attached from
 * the Available Images pool and detached back to it, through the model's own
 * attachFromAvailableImage() / detachToAvailableImage() row swaps, as the
 * *Image managers do (BaseImagesRelationManager). A logo is never burned.
 */
class LogosRelationManager extends RelationManager
{
    use AuthorizesRelationMutations;

    protected static string $relationship = 'partnerLogos';

    protected static ?string $recordTitleAttribute = 'path';

    protected static ?string $title = 'Logos';

    public function table(Table $table): Table
    {
        return $table
            ->defaultSort('display_order', 'asc')
            ->paginated([25, 50, 100])
            ->defaultPaginationPageOption(25)
            ->columns([
                ImageColumn::make('preview')
                    ->label('Preview')
                    ->getStateUsing(fn (PartnerLogo $record): string => $this->viewUrl($record))
                    ->height(48)
                    ->url(fn (PartnerLogo $record): string => $this->viewUrl($record))
                    ->openUrlInNewTab()
                    ->defaultImageUrl(null),
                TextColumn::make('path')
                    ->label('Filename')
                    ->searchable()
                    ->sortable(),
                TextColumn::make('logo_type')
                    ->label('Type')
                    ->badge(),
                TextColumn::make('alt_text')
                    ->label('Alt text')
                    ->formatStateUsing(MarkdownState::excerpt(50))
                    ->toggleable(),
                TextColumn::make('display_order')
                    ->label('Order')
                    ->sortable(),
                TextColumn::make('mime_type')
                    ->label('MIME type')
                    ->toggleable(isToggledHiddenByDefault: true),
            ])
            ->headerActions([
                Action::make('attach')
                    ->label('Attach logo')
                    ->icon('heroicon-o-paper-clip')
                    ->visible(fn (): bool => $this->hostRecordCanBeUpdated())
                    ->authorize(fn (): bool => $this->hostRecordCanBeUpdated())
                    ->schema([
                        Select::make('available_image_id')
                            ->label('Available image')
                            ->required()
                            ->getSearchResultsUsing(fn (string $search): array => AvailableImage::query()
                                ->where('path', 'like', "%{$search}%")
                                ->orWhere('original_name', 'like', "%{$search}%")
                                ->orWhere('comment', 'like', "%{$search}%")
                                ->orderBy('created_at', 'desc')
                                ->limit(50)
                                ->get()
                                ->mapWithKeys(fn (AvailableImage $img): array => [
                                    $img->id => $img->path.($img->comment ? ' — '.$img->comment : ''),
                                ])
                                ->all()
                            )
                            ->getOptionLabelUsing(fn (mixed $value): string => is_string($value) ? (AvailableImage::find($value)->path ?? $value) : '')
                            ->searchable(),
                        TextInput::make('logo_type')
                            ->label('Type')
                            ->required()
                            ->default('primary')
                            ->maxLength(50),
                        TextInput::make('alt_text')
                            ->label('Alt text')
                            ->maxLength(255)
                            ->nullable(),
                    ])
                    ->action(function (array $data): void {
                        $availableImage = AvailableImage::find($data['available_image_id']);

                        if (! $availableImage) {
                            Notification::make()
                                ->danger()
                                ->title('Image not found')
                                ->body('The selected image is no longer available.')
                                ->send();

                            return;
                        }

                        $ownerKey = $this->getOwnerRecord()->getKey();
                        $altText = $data['alt_text'] ?? null;
                        $logoType = $data['logo_type'] ?? null;

                        PartnerLogo::attachFromAvailableImage(
                            $availableImage,
                            is_scalar($ownerKey) ? (string) $ownerKey : '',
                            is_string($altText) && $altText !== '' ? $altText : null,
                            is_string($logoType) && $logoType !== '' ? $logoType : 'primary',
                        );

                        Notification::make()
                            ->success()
                            ->title('Logo attached')
                            ->send();
                    }),
            ])
            ->recordActions([
                Action::make('view_image')
                    ->label('View image')
                    ->icon('heroicon-o-eye')
                    ->color('gray')
                    ->url(fn (PartnerLogo $record): string => $this->viewUrl($record))
                    ->openUrlInNewTab(),
                Action::make('download')
                    ->label('Download')
                    ->icon('heroicon-o-arrow-down-tray')
                    ->color('gray')
                    ->url(fn (PartnerLogo $record): string => route('filament.admin.partner-logo.download', $this->routeParameters($record))),
                EditAction::make()
                    ->schema([
                        TextInput::make('logo_type')
                            ->label('Type')
                            ->required()
                            ->maxLength(50),
                        TextInput::make('alt_text')
                            ->label('Alt text')
                            ->maxLength(255)
                            ->nullable(),
                        TextInput::make('display_order')
                            ->label('Display order')
                            ->numeric()
                            ->integer()
                            ->required(),
                        TextInput::make('copyright')
                            ->label('Copyright')
                            ->maxLength(500)
                            ->nullable()
                            ->dehydrateStateUsing(fn (?string $state): ?string => filled($state) ? $state : null),
                    ]),
                Action::make('detach')
                    ->label('Detach')
                    ->icon('heroicon-o-arrow-path')
                    ->color('warning')
                    ->visible(fn (): bool => $this->hostRecordCanBeUpdated())
                    ->authorize(fn (): bool => $this->hostRecordCanBeUpdated())
                    ->requiresConfirmation()
                    ->modalHeading('Detach logo')
                    ->modalDescription('This will move the logo back to the available image pool. You can re-attach it later.')
                    ->action(function (PartnerLogo $record): void {
                        $record->detachToAvailableImage();

                        Notification::make()
                            ->success()
                            ->title('Logo detached and returned to pool')
                            ->send();
                    }),
                DeleteAction::make()
                    ->label('Delete permanently')
                    ->requiresConfirmation()
                    ->modalHeading('Delete logo permanently')
                    ->modalDescription('The logo file will be permanently deleted from storage and cannot be recovered.'),
            ]);
    }

    private function viewUrl(PartnerLogo $record): string
    {
        return route('filament.admin.partner-logo.view', $this->routeParameters($record));
    }

    /**
     * @return array{partner: string, partnerLogo: string}
     */
    private function routeParameters(PartnerLogo $record): array
    {
        return ['partner' => $record->partner_id, 'partnerLogo' => $record->id];
    }
}
