<?php

namespace App\Filament\Resources\PublicationEditionResource\RelationManagers;

use App\Filament\Concerns\AuthorizesRelationMutations;
use App\Filament\Support\MarkdownState;
use App\Filament\Support\TranslationFormSchema;
use App\Models\PublicationEdition;
use Filament\Actions\CreateAction;
use Filament\Actions\DeleteAction;
use Filament\Actions\EditAction;
use Filament\Forms\Components\MarkdownEditor;
use Filament\Forms\Components\TextInput;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\Rules\Unique;

/**
 * An edition's own texts (M6, pass 10), as its page prints them: the fields
 * of its publication's translation, plus its note. Only an edition whose
 * texts are not its publication's has them; a field left empty is empty on
 * that edition's page. Edition texts have no Resource of their own, so they
 * are created and edited here, in a modal.
 */
class TranslationsRelationManager extends RelationManager
{
    use AuthorizesRelationMutations;

    protected static string $relationship = 'translations';

    protected static ?string $recordTitleAttribute = 'title';

    protected static ?string $title = 'Texts';

    public function form(Schema $schema): Schema
    {
        $edition = $this->ownerEdition();

        return $schema
            ->components([
                Section::make('Content')
                    ->schema([
                        TranslationFormSchema::languageField()
                            ->unique(
                                table: 'publication_edition_translations',
                                column: 'language_id',
                                modifyRuleUsing: fn (Unique $rule): Unique => $rule->where('publication_edition_id', $edition->id),
                                ignoreRecord: true,
                            )
                            ->validationMessages(['unique' => 'This edition already has texts in this language.']),
                        TextInput::make('title')
                            ->required()
                            ->maxLength(255),
                        TextInput::make('subtitle')
                            ->maxLength(255)
                            ->nullable(),
                        MarkdownEditor::make('description')
                            ->helperText('About this edition (Markdown).')
                            ->minHeight('7.5rem')
                            ->columnSpanFull(),
                        MarkdownEditor::make('introduction')
                            ->helperText('More about this edition (Markdown).')
                            ->minHeight('7.5rem')
                            ->columnSpanFull(),
                        MarkdownEditor::make('note')
                            ->helperText('A note on this edition, as written (Markdown).')
                            ->minHeight('4.5rem')
                            ->columnSpanFull(),
                    ])
                    ->columns(2),
                Section::make('Credits')
                    ->description('The credit lines as printed.')
                    ->schema([
                        MarkdownEditor::make('author_credit')
                            ->label('Author credit')
                            ->minHeight('4.5rem'),
                        MarkdownEditor::make('photography_credit')
                            ->label('Photography credit')
                            ->minHeight('4.5rem'),
                        MarkdownEditor::make('coordination_credit')
                            ->label('Coordination credit')
                            ->minHeight('4.5rem'),
                    ])
                    ->columns(3),
            ]);
    }

    public function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with([
                'language:id,internal_name',
            ]))
            ->defaultSort('language_id', 'asc')
            ->paginated([25, 50, 100])
            ->defaultPaginationPageOption(25)
            ->columns([
                TextColumn::make('language.internal_name')
                    ->label('Language')
                    ->sortable()
                    ->badge(),
                TextColumn::make('title')
                    ->formatStateUsing(MarkdownState::inline())
                    ->searchable()
                    ->sortable(),
                TextColumn::make('note')
                    ->formatStateUsing(MarkdownState::inline())
                    ->limit(60)
                    ->placeholder('—'),
                TextColumn::make('updated_at')
                    ->label('Updated')
                    ->dateTime()
                    ->sortable()
                    ->toggleable(isToggledHiddenByDefault: true),
            ])
            ->headerActions([
                CreateAction::make()
                    ->fillForm(fn (): array => [
                        'language_id' => $this->ownerEdition()->language_id,
                    ]),
            ])
            ->recordActions([
                EditAction::make(),
                DeleteAction::make(),
            ]);
    }

    private function ownerEdition(): PublicationEdition
    {
        /** @var PublicationEdition $record */
        $record = $this->ownerRecord;

        return $record;
    }
}
